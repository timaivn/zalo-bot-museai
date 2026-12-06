import { getUidCapture } from '../crm/uid/UidCaptureService';
import {
    MuteAction,
    MuteDuration,
    AcceptFriendRequestResponse,
    AddReactionResponse,
    AddUnreadMarkResponse,
    AddUserToGroupResponse,
    API,
    BlockUserResponse,
    ChangeGroupAvatarResponse,
    ChangeGroupNameResponse,
    CreateGroupResponse,
    CreateReminderOptions,
    CreateReminderResponse,
    DeleteChatLastMessage,
    DeleteChatResponse,
    DeleteMessageDestination,
    DeleteMessageResponse,
    DisableGroupLinkResponse,
    DisperseGroupResponse,
    EditReminderOptions,
    EditReminderResponse,
    EnableGroupLinkResponse,
    FindUserResponse,
    ForwardMessagePayload,
    ForwardMessageResponse,
    GetAliasListResponse,
    GetAllFriendsResponse,
    GetAllGroupsResponse,
    GetArchivedChatListResponse,
    GetFriendRequestStatusResponse,
    GetGroupChatHistoryResponse,
    GetListReminderResponse,
    GetPendingGroupMembersResponse,
    GetPinConversationsResponse,
    GetReminderResponse,
    GetReminderResponsesResponse,
    GetSentFriendRequestResponse,
    GroupInfoResponse,
    KeepAliveResponse,
    LeaveGroupResponse,
    ListReminderOptions,
    MessageContent,
    Reactions,
    RejectFriendRequestResponse,
    RemoveFriendAliasResponse,
    RemoveReminderResponse,
    RemoveUserFromGroupResponse, SendBankCardPayload,
    SendBankCardResponse,
    SendCardResponse,
    SendSeenEventResponse,
    SendFriendRequestResponse,
    SendVideoOptions,
    SendVideoResponse,
    SendVoiceOptions,
    SendVoiceResponse,
    SetHiddenConversationsResponse,
    SetPinnedConversationsResponse,
    StickerDetailResponse,
    ThreadType,
    UnBlockUserResponse,
    UndoFriendRequestResponse,
    UndoPayload,
    UndoResponse,
    UpdateArchivedChatListResponse,
    UpdateArchivedChatListTarget,
    UpdateGroupSettingsOptions,
    UpdateGroupSettingsResponse,
    UserInfoResponse,
    UserMessage
} from "zca-js";
import axios from "axios";
import path from "path";
import * as fs from "node:fs";
import {SendMessageResult} from "zca-js/dist/apis/sendMessage";
import {SendCardOptions} from "zca-js/dist/apis/sendCard";
import ConnectionManager from "../../utils/ConnectionManager";
import {SendLinkOptions, SendLinkResponse} from "zca-js/dist/apis/sendLink";
import {GetGroupLinkDetailResponse} from "zca-js/dist/apis/getGroupLinkDetail";
import {imageSize} from "image-size";
import {convertThreadType, isImageFile} from "../../utils/Utils";
import Logger from "../../utils/Logger";
import { enqueueZaloOutboxOnError } from "../outbox/outboxProducers";
import {
    buildGetGiV2Payload,
    buildScannedGroupMembers,
    chunkMemberIds,
    chunkRetryDelayMs,
    extractGroupMemberUids,
    mergeGetGiV2IntoGroupInfo,
    NativeScanGroupResponse,
    needsGetGiV2Enrich,
    normalizeScanGroupId,
    shouldSkipRescan,
} from "./zaloGroupScan";
import { guardFriendAction } from "./friendActionGuard";


interface Auth {
    cookies: string;
    imei: string;
    userAgent: string;
    accountId?: string;
    zalo_id?: string;
    zaloId?: string;
}
export default class ZaloService {
    private static instances: Map<string, ZaloService> = new Map();
    private api: API | undefined;
    private auth: Auth;
    private zaloId: string | null = null;

    /**
     * Khởi tạo một đối tượng ZaloService mới
     * @param auth ID Zalo của người dùng
     */
    constructor(auth: Auth) {
        this.auth = auth;
    }

    /**
     * B9: trả `API` đã kết nối hoặc throw rõ ràng — thay cho `(this.api as any)`
     * khắp file (khôi phục type zca-js + thêm guard runtime thay vì cast mù).
     */
    private requireApi(): API {
        if (!this.api) throw new Error('Tài khoản Zalo chưa kết nối (api chưa sẵn sàng)');
        return this.api;
    }
    
    /**
     * Lấy hoặc tạo một instance của ZaloService
     * @returns Promise<ZaloService> Instance của ZaloService
     * @param auth
     * @param isReconnection Whether this is a reconnection (force delete old connection and create new)
     */
    public static async getInstance(auth: any, isReconnection: boolean = false): Promise<ZaloService> {
        const parsedAuth = typeof auth === 'string' ? JSON.parse(auth) : auth;
        // Cookie rỗng ⇒ key '' dùng chung cho mọi account (≥2 kết nối là gọi nhầm account) — từ chối.
        if (!parsedAuth?.cookies) throw new Error('Tài khoản chưa kết nối.');
        const key = Buffer.from(parsedAuth.cookies).toString('base64');

        // If reconnection, remove existing instance to force recreation
        // Nếu reconnection, xóa instance hiện có để buộc tạo lại
        if (isReconnection && this.instances.has(key)) {
            Logger.log(`[${new Date().toISOString()}] [ZaloService] 🔄 Reconnection: Removing existing ZaloService instance`);
            this.instances.delete(key);
        }

        if (!this.instances.has(key)) {
            const instance = new ZaloService(parsedAuth);
            await instance.initialize(isReconnection);
            this.instances.set(key, instance);
        }
        return this.instances.get(key)!;
    }

    /**
     * Remove a ZaloService instance by zaloId (called when account is disconnected/removed).
     * Prevents stale API instances from accumulating in memory.
     */
    public static removeInstanceByZaloId(zaloId: string): void {
        for (const [key, instance] of this.instances) {
            if (instance.zaloId === zaloId) {
                this.instances.delete(key);
                Logger.log(`[ZaloService] 🗑️ Removed instance for zaloId=${zaloId}`);
                return;
            }
        }
    }

    /**
     * Khởi tạo API Zalo cho instance hiện tại
     * SỬ DỤNG ConnectionManager làm single source of truth
     * API-only mode: không start listener (chỉ dùng cho gọi API)
     * @param isReconnection Whether this is a reconnection (force delete old connection and create new)
     */
    private async initialize(isReconnection: boolean = false): Promise<void> {
        Logger.log(`[${new Date().toISOString()}] [ZaloService] Initializing${isReconnection ? ' (reconnection mode)' : ''}...`);

        // First try: reuse existing connection by zaloId (avoids authKey mismatch
        // when DB stores encrypted cookies but QR login stored plain cookies).
        const existingZaloId = this.auth.accountId || this.auth.zalo_id || this.auth.zaloId || '';
        if (existingZaloId && !isReconnection) {
            const existing = ConnectionManager.getConnection(existingZaloId);
            if (existing?.api) {
                this.api = existing.api;
                this.zaloId = this.api.getOwnId();
                Logger.log(`[${new Date().toISOString()}] [ZaloService] ✅ Initialized for ${this.zaloId} - Reused existing connection (API-only mode)`);
                return;
            }
        }

        // Fallback: get or create connection via auth cookies
        const connection = await ConnectionManager.getOrCreateConnection(this.auth, false, undefined, isReconnection);

        this.api = connection.api;
        this.zaloId = this.api.getOwnId();

        Logger.log(`[${new Date().toISOString()}] [ZaloService] ✅ Initialized for ${this.zaloId} - Using shared API instance from ConnectionManager (API-only mode, no listener)`);
    }

    /**
     * Lấy Zalo ID của người dùng hiện tại
     */
    public getZaloId(): string | null {
        return this.zaloId;
    }


    /**
     * Gửi tin nhắn
     * @param message Nội dung tin nhắn (chuỗi hoặc đối tượng MessageContent)
     * @param threadId ID của cuộc trò chuyện
     * @param type Loại tin nhắn (tùy chọn)
     * @param typeMessage Loại tin nhắn đặc biệt (tùy chọn, ví dụ: 'file',...)
     * @param quote Tin nhắn trích dẫn (tùy chọn)
     * @param mentions Tag all hoặc tag member trong 1 group
     * @param styles định dạng văn bản
     * @returns Promise chứa kết quả gửi tin nhắn và tệp đính kèm
     */
    public async sendMessage(
        message: string | { msg: string, attachments?: any[], quote?: any, mentions?: any },
        threadId: string,
        type?: ThreadType | number,
        typeMessage = null,
        quote: any = null,
        mentions: any = null,
        styles: any = null
    ): Promise<{ message: SendMessageResult | null; attachment: SendMessageResult[] }> {
        let filesPath: string[] = [];
        try {
            if (!this.api) {
                throw new Error("API not initialized. Please ensure you've called initialize() first.");
            }

            let messageContent: MessageContent;

            // ALWAYS use API from ConnectionManager for consistency
            // LUÔN sử dụng API từ ConnectionManager để đảm bảo tính nhất quán
            const zaloId = this.api.getOwnId();
            const connection = ConnectionManager.getConnection(zaloId);
            const apiSending = connection?.api || this.api;

            Logger.log(`[${new Date().toISOString()}] [ZaloService] 📤 Sending message using ${connection ? 'ConnectionManager API' : 'local API'}`);

            if (typeof message === 'string') {
                messageContent = {msg: message};
            } else {
                if (typeMessage == 'file') {
                    if (!message?.attachments || message?.attachments.length === 0) {
                        throw new Error("No attachments provided for file type message");
                    }


                    filesPath = await this.handleDownloadAttachments(message.attachments);

                    // Đọc metadata nếu là ảnh
                    // nếu không phải ảnh thì gửi thẳng file url
                    message.attachments = filesPath.map(filePath => {
                        let attachment: any;

                        if (isImageFile(filePath)) {
                            const buffer = fs.readFileSync(filePath);
                            const baseName = path.basename(filePath);
                            const metadata: any = {totalSize: buffer.length};
                            try {
                                const {width, height} = imageSize(buffer);
                                metadata.width = width ?? 0;
                                metadata.height = height ?? 0;

                                attachment = {
                                    data: buffer,
                                    filename: baseName,
                                    metadata: metadata,
                                }
                            } catch (err) {
                                console.warn(`⚠️ Không đọc được kích thước ảnh: ${filePath}`, err);
                            }
                        } else {
                            attachment = filePath
                        }

                        return attachment;
                    });
                    messageContent = message;
                } else {
                    messageContent = message;
                }
            }

            if (mentions) {
                messageContent.mentions = typeof mentions === 'string' ? JSON.parse(mentions) : mentions;
            }

            if (quote) {
                const quoteParsed = typeof quote === 'string' ? JSON.parse(quote) : quote;
                // Support both old format (with data wrapper) and new format (top level per SendMessageQuote type)
                const quoteData = quoteParsed.data || quoteParsed;

                // ThreadType.Group = 1, ThreadType.User = 0
                const isGroupThread = (type === ThreadType.Group || type === 1);

                let quoteContent = quoteData.content;
                let quoteMsgType: string = quoteData.msgType || 'webchat';

                // ── Chuẩn hoá msgType cho từng loại ────────────────────────────────
                // chat.recommended / chat.link = link được share (Facebook, web, ...)
                // Real Zalo dùng cliMsgType=1 (webchat) + qmsg=JSON string content
                // Nếu để nguyên 'chat.recommended' → getClientMessageType() = 38
                // → Zalo hiển thị "[danh thiếp] undefined" vì 38 = card type
                if (quoteMsgType === 'chat.recommended' || quoteMsgType === 'chat.link') {
                    quoteMsgType = 'webchat';
                }

                // ── Stringify content cho individual chat ───────────────────────────
                // zca-js:  qmsg = typeof content == "string" ? content : prepareQMSG(content)
                // prepareQMSG() trả về "" cho mọi loại trừ chat.todo
                // → Nếu content là object, qmsg="" → Zalo không hiển thị được quote
                //
                // Real Zalo (evidence từ webhook log):
                //   text  : cliMsgType=1,  qmsg="the text"
                //   link  : cliMsgType=1,  qmsg=JSON string of TAttachmentContent
                //   file  : cliMsgType=46, qmsg=JSON string of TAttachmentContent
                //
                // → Individual: stringify để qmsg nhận được JSON string ✓
                // → Group: giữ object để prepareQMSGAttach() build qmsgAttach đúng ✓
                if (!isGroupThread && typeof quoteContent === 'object' && quoteContent !== null) {
                    quoteContent = JSON.stringify(quoteContent);
                }

                messageContent.quote = {
                    content: quoteContent,
                    msgType: quoteMsgType,
                    propertyExt: quoteData.propertyExt ?? undefined,
                    uidFrom: quoteData.uidFrom,
                    msgId: String(quoteData.msgId),
                    cliMsgId: String(quoteData.cliMsgId),
                    ts: String(quoteData.ts),
                    ttl: quoteData.ttl ?? 0,
                };
            }

            if (styles) {
                messageContent.styles = typeof styles === 'string' ? JSON.parse(styles) : styles;
            }

            return await apiSending.sendMessage(messageContent, threadId, type);
        } catch (error: any) {
            // A2: text trần + lỗi tạm thời + flag đa kênh BẬT → xếp outbox gửi lại; vẫn ném lỗi như cũ.
            // api null (chưa initialize) thì getOwnId không có ⇒ lấy id account trong auth.
            const ownerZaloId = (() => { try { return this.api?.getOwnId?.() || ''; } catch { return ''; } })()
                || String(this.auth.accountId || this.auth.zalo_id || this.auth.zaloId || '');
            if (!ownerZaloId) {
                Logger.warn(`[ZaloService] sendMessage lỗi nhưng thiếu zaloId — không xếp outbox (${threadId})`);
            } else {
                enqueueZaloOutboxOnError({ zaloId: ownerZaloId, threadId, threadType: Number(type) || 0, message, error });
            }
            throw new Error("Error sending message: " + (error?.message || error));
        } finally {
            // Xóa các file tạm thời sau khi gửi
            if (filesPath.length > 0) {
                await this.deleteTemporaryFiles(filesPath);
            }
        }
    }

    /**
     * Gửi sticker
     * @param stickerId ID của sticker cần gửi
     * @param threadId ID của người/nhóm cần gửi
     * @param type Loại thread: người dùng/nhóm (mặc định là người dùng)
     * @returns Promise chứa kết quả gửi sticker
     */
    public async sendSticker(stickerId: number, threadId: string, type: ThreadType = ThreadType.User): Promise<SendMessageResult> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            // Lấy chi tiết sticker
            const stickersDetail = await this.api.getStickersDetail(stickerId);
            if (stickersDetail.length === 0) {
                throw new Error("Sticker not found");
            }

            // Gửi sticker
            return await this.api.sendSticker(stickersDetail[0], threadId, type);
        } catch (error: any) {
            throw new Error("Error sending sticker: " + error.message || error);
        }
    }

    /**
     * Thêm biểu tượng cảm xúc (reaction) vào tin nhắn
     * @param reaction Biểu tượng cảm xúc cần thêm (thuộc enum Reactions)
     * @param message Đối tượng Message cần thêm biểu tượng cảm xúc
     * @returns Promise<AddReactionResponse>
     */
    public async addReaction(reaction: keyof typeof Reactions, message: string): Promise<AddReactionResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            const parsedMessage = JSON.parse(message);
            const msgId = String(parsedMessage.data?.msgId || parsedMessage.msgId || '0');
            // cliMsgId MUST be a parseable integer - fallback to msgId if missing/empty
            const rawCliMsgId = parsedMessage.data?.cliMsgId || parsedMessage.cliMsgId;
            const cliMsgId = (rawCliMsgId && String(rawCliMsgId) !== '' && String(rawCliMsgId) !== 'undefined')
                ? String(rawCliMsgId)
                : msgId;

            const dest = {
                data: { msgId, cliMsgId },
                threadId: String(parsedMessage.threadId || ''),
                type: parsedMessage.type ?? 0,
            };
            return await this.api.addReaction(Reactions[reaction], dest as any);
        } catch (error: any) {
            throw new Error("Error sending reaction: " + (error.message || error));
        }
    }

    /**
     * Xử lý tải xuống các tệp đính kèm
     * @param attachments Mảng các URL của tệp đính kèm
     * @returns Promise<string[]> Mảng đường dẫn của các tệp đã tải xuống
     */
    private async handleDownloadAttachments(attachments: string[]): Promise<string[]> {
        const downloadedFiles: string[] = [];
        const imageDir = path.join(__dirname, '..', '..', 'data', 'image_message');

        // Đảm bảo thư mục tồn tại
        if (!fs.existsSync(imageDir)) {
            fs.mkdirSync(imageDir, {recursive: true});
        }

        for (const fileUrl of attachments) {
            try {
                let filePath = '';
                const u = new URL(fileUrl);
                const timestamp = Date.now();
                const randomString = this.generateRandomString(5);
                const fileName = this.getFileNameFromUrl(fileUrl);

                //  TH gửi file, tạo hẳn folder tạm để giữ tên file nguyên bản
                if (u.searchParams.get("name")) {
                    // Tạo folder tạm
                    const folderPathCreated = path.join(imageDir, `${timestamp}_${randomString}`);
                    fs.mkdirSync(folderPathCreated, {recursive: true});
                    filePath = path.join(folderPathCreated, `${fileName}`);
                } else {
                    filePath = path.join(imageDir, `${timestamp}_${randomString}_${fileName}`);
                }

                const response = await axios({
                    method: 'GET',
                    url: fileUrl,
                    responseType: 'stream'
                });

                const writer = fs.createWriteStream(filePath);
                response.data.pipe(writer);

                await new Promise<void>((resolve, reject) => {
                    writer.on('finish', () => resolve());
                    writer.on('error', reject);
                });

                downloadedFiles.push(filePath);
            } catch (error) {
                // console.error(`Error downloading file from ${fileUrl}:`, error);
            }
        }

        return downloadedFiles;
    }

    private getFileNameFromUrl(url: string): string | null {
        const u = new URL(url);
        return u.searchParams.get("name") || path.basename(u.pathname)
    }

    /**
     * Tạo chuỗi ngẫu nhiên
     * @param length Độ dài của chuỗi cần tạo
     * @returns string Chuỗi ngẫu nhiên
     */
    private generateRandomString(length: number): string {
        const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        let result = '';
        for (let i = 0; i < length; i++) {
            result += characters.charAt(Math.floor(Math.random() * characters.length));
        }
        return result;
    }

    /**
     * Xóa các tệp tạm thời
     * @param filePaths Mảng đường dẫn của các tệp cần xóa
     * xóa cả folder tạm với trường hợp gửi file
     */
    private async deleteTemporaryFiles(filePaths: string[]): Promise<void> {
        const baseFolder = path.join(__dirname, "..", "..", "data", "image_message");
        for (const filePath of filePaths) {
            try {
                await fs.promises.unlink(filePath);

                const folderPath = path.dirname(filePath);
                const relative = path.relative(baseFolder, folderPath);

                if (relative === "") {
                    // file nằm trực tiếp trong image_message -> chỉ xoá file
                } else if (!relative.startsWith("..") && !path.isAbsolute(relative)) {
                    // folderPath là con của baseFolder -> xoá luôn folder
                    await fs.promises.rmdir(folderPath, {recursive: true});
                }

            } catch (error) {
                // console.error(`Error deleting temporary file ${filePath}:`, error);
            }
        }
    }

    /**
     * Lấy danh sách sticker dựa trên từ khóa
     * @param keyword Từ khóa tìm kiếm sticker
     */
    public async getStickers(keyword: string): Promise<number[]> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getStickers(keyword);
        } catch (error: any) {
            throw new Error("Error getting stickers: " + error.message || error);
        }
    }

    /**
     * Lấy chi tiết của các sticker dựa trên ID
     * @param stickerIds ID của sticker hoặc mảng các ID sticker cần lấy chi tiết
     */
    public async getStickersDetail(stickerIds: number | number[]): Promise<StickerDetailResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getStickersDetail(stickerIds);
        } catch (error: any) {
            throw new Error("Error getting sticker details: " + error.message || error);
        }
    }

    /**
     * Lấy tất cả sticker trong một category/pack
     * @param cateId ID category sticker
     */
    public async getStickerCategoryDetail(cateId: number): Promise<StickerDetailResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getStickerCategoryDetail(cateId);
        } catch (error: any) {
            throw new Error("Error getting sticker category detail: " + error.message || error);
        }
    }

    /**
     * Thu hồi tin nhắn
     * @param message Đối tượng Message cần thu hồi
     * @returns Promise<UndoResponse>
     */
    public async undoMessage(message: any): Promise<UndoResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            const parsedMessage = JSON.parse(message);
            const undoOptions: UndoPayload = {
                msgId: parsedMessage.data.msgId,
                cliMsgId: parsedMessage.data.cliMsgId,
            };

            // Dùng convertThreadType để đảm bảo group dùng ThreadType.Group (1), user dùng ThreadType.User (0)
            const threadType = convertThreadType(parsedMessage.type);
            const uidFrom: string | undefined = parsedMessage.data?.uidFrom;

            Logger.log(`[ZaloService] undoMessage: msgId=${parsedMessage.data.msgId} threadId=${parsedMessage.threadId} type=${threadType}(raw=${parsedMessage.type})${uidFrom ? ` uidFrom=${uidFrom}` : ''}`);

            // Trưởng/phó nhóm thu hồi tin nhắn của thành viên - cần gửi uidFrom
            if (uidFrom && threadType === ThreadType.Group) {
                return await this.adminRecallGroupMessage(undoOptions, parsedMessage.threadId, uidFrom);
            }

            return await this.api.undo(undoOptions, parsedMessage.threadId, threadType);
        } catch (error: any) {
            throw new Error("Error undoing message: " + (error.message || error));
        }
    }

    /**
     * Admin (trưởng/phó nhóm) thu hồi tin nhắn của thành viên khác trong nhóm.
     * Dùng deleteMessage(onlyMe=false) → xóa cho tất cả thành viên.
     * Endpoint /api/group/undomsg chỉ hỗ trợ người gửi tự thu hồi, không hỗ trợ admin thu hồi của người khác.
     */
    private async adminRecallGroupMessage(
        payload: UndoPayload,
        threadId: string,
        uidFrom: string,
    ): Promise<any> {
        if (!this.api) throw new Error("API not initialized");

        Logger.log(`[ZaloService] adminRecallGroupMessage: msgId=${payload.msgId} threadId=${threadId} uidFrom=${uidFrom}`);

        // deleteMessage với onlyMe=false xóa tin nhắn cho tất cả thành viên nhóm
        // Điều kiện: isSelf=false (admin != sender) nên không bị reject bởi zca-js
        return await this.api.deleteMessage(
            {
                threadId,
                type: ThreadType.Group,
                data: {
                    msgId: String(payload.msgId),
                    cliMsgId: String(payload.cliMsgId),
                    uidFrom: String(uidFrom),
                },
            },
            false, // onlyMe = false → xóa cho tất cả
        );
    }

    /**
     * Xóa một hoặc nhiều thành viên khỏi nhóm
     * @param memberId ID của thành viên hoặc mảng các ID thành viên cần xóa khỏi nhóm
     * @param groupId ID của nhóm
     */
    public async removeUserFromGroup(memberId: string | string[], groupId: string): Promise<RemoveUserFromGroupResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.removeUserFromGroup(memberId, groupId);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Thay đổi ảnh đại diện của nhóm
     * @param avatarPath Đường dẫn đến file ảnh đại diện mới
     * @param groupId ID của nhóm cần thay đổi ảnh đại diện
     */
    public async changeGroupAvatar(avatarPath: string, groupId: string): Promise<ChangeGroupAvatarResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.changeGroupAvatar(avatarPath, groupId);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Thay đổi tên nhóm
     * @param name Tên mới của nhóm
     * @param groupId ID của nhóm cần đổi tên
     */
    public async changeGroupName(name: string, groupId: string): Promise<ChangeGroupNameResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.changeGroupName(name, groupId);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Gửi yêu cầu kết bạn đến một người dùng Zalo
     * @param msg Nội dung tin nhắn kèm theo yêu cầu kết bạn
     * @param userId ID của người dùng mà bạn muốn gửi yêu cầu kết bạn
     */
    public async sendFriendRequest(msg: string, userId: string): Promise<SendFriendRequestResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            guardFriendAction(this.zaloId || this.auth.accountId || '', 'friend_request');
            return await this.api.sendFriendRequest(msg, userId);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Tìm kiếm người dùng Zalo dựa trên số điện thoại
     * @param phoneNumber Số điện thoại của người dùng cần tìm kiếm
     */
    public async findUser(phoneNumber: string): Promise<FindUserResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.findUser(phoneNumber);
        } catch (error) {
            throw error;
        }
    }


    /**
     * Lấy danh sách tất cả bạn bè của người dùng hiện tại
     */
    public async getAllFriends(): Promise<GetAllFriendsResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getAllFriends();
        } catch (error) {
            throw error;
        }
    }

    /**
     * Lấy danh sách tất cả các nhóm mà người dùng hiện tại tham gia
     */
    public async getAllGroups(): Promise<GetAllGroupsResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getAllGroups();
        } catch (error) {
            throw error;
        }
    }

    /**
     * Xóa tin nhắn
     * @param message Đối tượng Message cần xóa
     * @param onlyMe Chỉ xóa tin nhắn cho bản thân (mặc định là true)
     */
    public async deleteMessage(message: any, onlyMe: boolean = true): Promise<DeleteMessageResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        const parsedMessage = JSON.parse(message);
        let options: DeleteMessageDestination = {
            data: {
                cliMsgId: parsedMessage.data.cliMsgId,
                msgId: parsedMessage.data.msgId,
                uidFrom: parsedMessage.data.uidFrom,
            },
            threadId: parsedMessage.threadId,
            type: parsedMessage.type
        }

        // if (parsedMessage.type === ThreadType.User) {
        //     message = new UserMessage(this.api.getOwnId(), parsedMessage.data);
        // } else if (parsedMessage.type === ThreadType.Group) {
        //     message = new GroupMessage(this.api.getOwnId(), parsedMessage.data);
        // }

        try {
            return await this.api.deleteMessage(options, onlyMe);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Xóa đoạn chat (ẩn hội thoại phía server)
     * @param lastMessage Thông tin tin nhắn cuối cùng trong hội thoại
     * @param threadId ID của hội thoại
     * @param type Loại hội thoại (User/Group)
     */
    public async deleteChat(lastMessage: DeleteChatLastMessage, threadId: string, type: ThreadType = ThreadType.User): Promise<DeleteChatResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }
        try {
            return await this.api.deleteChat(lastMessage, threadId, type);
        } catch (error: any) {
            throw new Error("Error deleting chat: " + (error.message || error));
        }
    }

    /**
     * Tạo một nhóm mới trên Zalo
     * @param options Các tùy chọn để tạo nhóm, bao gồm thông tin như tên nhóm, danh sách thành viên, v.v.
     */
    public async createGroup(options: any): Promise<CreateGroupResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        let filesPath: string[] = [];
        if (options.members && !Array.isArray(options.members)) {
            options.members = options.members.split(",");
        }

        const avatarUrl = options.avatarSource || '';
        if (avatarUrl) {
            filesPath = await this.handleDownloadAttachments([avatarUrl]);
            if (filesPath.length) {
                options.avatarSource = filesPath[0];
            }
        }

        try {
            return await this.api.createGroup(options);
        } catch (error) {
            throw error;
        } finally {
            // Xóa các file tạm thời sau khi gửi
            if (filesPath.length > 0) {
                await this.deleteTemporaryFiles(filesPath);
            }
        }
    }

    public async disperseGroup(groupId: string): Promise<DisperseGroupResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.disperseGroup(groupId);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Chặn một người dùng Zalo
     * @param userId ID của người dùng cần chặn
     */
    public async blockUser(userId: string): Promise<BlockUserResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }
        try {
            return await this.api.blockUser(userId);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Lấy danh sách nhóm chung với một người dùng
     * @param userId ID của người dùng cần xem nhóm chung
     */
    public async getRelatedFriendGroup(userId: string): Promise<any> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }
        try {
            return await this.requireApi().getRelatedFriendGroup(userId);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Thêm một hoặc nhiều người dùng vào nhóm
     * @param memberId ID của thành viên hoặc mảng các ID thành viên cần thêm vào nhóm
     * @param groupId ID của nhóm
     */
    public async addUserToGroup(memberId: string | string[], groupId: string): Promise<AddUserToGroupResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            guardFriendAction(this.zaloId || this.auth.accountId || '', 'add_to_group', Array.isArray(memberId) ? memberId.length : 1);
            return await this.api.addUserToGroup(memberId, groupId);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Chấp nhận lời mời kết bạn từ một người dùng Zalo
     * @param userId ID của người dùng đã gửi lời mời kết bạn
     */
    public async acceptFriendRequest(userId: string): Promise<AcceptFriendRequestResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.acceptFriendRequest(userId);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Bỏ chặn một người dùng Zalo
     * @param userId ID của người dùng cần bỏ chặn
     */
    public async unblockUser(userId: string): Promise<UnBlockUserResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.unblockUser(userId);
        } catch (error) {
            throw error;
        }
    }


    /**
     * Lấy context của phiên đăng nhập hiện tại (uid, phone, loginInfo, ...)
     */
    public getContext(): any {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }
        return this.api.getContext();
    }

    /**
     * Lấy thông tin của người dùng Zalo
     * @param userId ID của người dùng cần lấy thông tin
     */
    public async getUserInfo(userId: string | string[]): Promise<UserInfoResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            const res = await this.api.getUserInfo(userId);
            const owner = this.zaloId || this.auth?.accountId || this.auth?.zalo_id || this.auth?.zaloId || '';
            if (owner) getUidCapture().userInfo(String(owner), res, 'getUserInfo.ui');
            return res;
        } catch (error: any) {
            throw new Error(error.message || error);
        }
    }

    public async getAliasList(count: number = 100, page: number = 1): Promise<GetAliasListResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getAliasList(count, page);
        } catch (error: any) {
            throw new Error(error.message || error);
        }
    }

    /**
     * Gửi nhiều danh thiếp (cards) đến một hoặc nhiều người dùng hoặc nhóm
     * @param cardsInfo Mảng chứa thông tin về các danh thiếp cần gửi
     * @returns Promise<SendCardResponse[]>
     */
    public async sendCard(cardsInfo: Array<{
        options: SendCardOptions,
        threadId: string,
        type?: ThreadType,
        quote?: any
    }>): Promise<SendCardResponse[]> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            const sendPromises = cardsInfo.map(({options, threadId, type = ThreadType.User, quote}) => {
                if (!this.api) {
                    throw new Error("API became undefined during execution.");
                }
                const quoteParsed = quote ? (typeof quote === 'string' ? JSON.parse(quote) : quote) : null;
                const payload = quoteParsed ? { ...(options as any), quote: quoteParsed } : options;
                return this.requireApi().sendCard(payload, threadId, type);
            });

            return await Promise.all(sendPromises);
        } catch (error: any) {
            throw new Error("Error sending multiple cards: " + (error.message || error));
        }
    }

    /**
     * Gọi trực tiếp endpoint nội bộ Zalo PC `GET /api/group/getgi/v2` có kèm `imei`/`mpage`/`mcount`
     * để lấy đủ `memberIds` cho nhóm cộng đồng (`type = 2`) hoặc nhóm ẩn danh sách (`lockViewMember = 1`).
     */
    public async getGroupInfoV2(groupId: string, mpage: number = 1, mcount: number = 100): Promise<any> {
        const api = this.requireApi();
        if (typeof (api as any).__getGroupInfoV2 !== "function") {
            api.custom<{ groupId: string; mpage: number; mcount: number }, any>(
                "__getGroupInfoV2",
                async ({ ctx, utils, props }) => {
                    const serviceUrls = (api as any).zpwServiceMap?.group;
                    if (!serviceUrls || !serviceUrls[0]) {
                        throw new Error("Missing group zpwServiceMap URL");
                    }
                    const payload = buildGetGiV2Payload(props.groupId, String(ctx.imei || this.auth?.imei || ""), props.mpage, props.mcount);
                    const encryptedParams = utils.encodeAES(JSON.stringify(payload));
                    if (!encryptedParams) {
                        throw new Error("Failed to encrypt getgi/v2 params");
                    }
                    const url = utils.makeURL(`${serviceUrls[0]}/api/group/getgi/v2`, { params: encryptedParams });
                    const response = await utils.request(url, { method: "GET" });
                    return utils.resolve(response);
                }
            );
        }
        return await (api as any).__getGroupInfoV2({ groupId: String(groupId), mpage, mcount });
    }

    /**
     * Lấy thông tin chi tiết của một nhóm hoặc nhiều nhóm.
     * Tự động enrich qua `/api/group/getgi/v2` khi nhóm ẩn danh sách thành viên (`lockViewMember = 1` / `type = 2`).
     * */
    public async getGroupInfo(groupId: string | string[]): Promise<GroupInfoResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            const res = await this.api.getGroupInfo(groupId);
            const gridInfoMap = (res as any)?.gridInfoMap;
            if (gridInfoMap && typeof gridInfoMap === "object") {
                const entries = Object.entries(gridInfoMap);
                let enrichedCount = 0;
                for (const [gid, gData] of entries) {
                    if (!needsGetGiV2Enrich(gData)) continue;
                    try {
                        if (enrichedCount > 0) {
                            await new Promise((r) => setTimeout(r, 100));
                        }
                        const giV2 = await this.getGroupInfoV2(gid, 1, 100);
                        gridInfoMap[gid] = mergeGetGiV2IntoGroupInfo(gData, giV2);
                        enrichedCount++;
                    } catch (enrichErr: any) {
                        Logger.warn(`[ZaloService] getGroupInfoV2 enrich skipped for ${gid}: ${enrichErr?.message || enrichErr}`);
                    }
                }
            }
            const owner = this.zaloId || this.auth?.accountId || this.auth?.zalo_id || this.auth?.zaloId || '';
            if (owner) getUidCapture().groupInfo(String(owner), res, 'getGroupInfo.ui');
            return res;
        } catch (error: any) {
            throw new Error(`Error getting group info: ${error.message || error}`);
        }
    }

    /**
     * Quét toàn bộ thành viên nhóm (kể cả nhóm cộng đồng / ẩn danh sách) hoàn toàn local
     * qua `/api/group/getgi/v2` + `/api/social/group/members` (`getGroupMembersInfo`), không gửi cookie ra ngoài.
     *
     * Guard chống lặp: cùng một nhóm đang quét dở → trả về lời hứa đang chạy;
     * vừa quét xong trong `SCAN_COOLDOWN_MS` → trả lại kết quả lần vừa quét, không bắn lại API Zalo.
     */
    public async scanGroupMembers(groupId: string): Promise<NativeScanGroupResponse> {
        const gid = normalizeScanGroupId(groupId);
        if (!gid) {
            return { success: false, groupId: gid, totalMembers: 0, members: [], error: "Missing groupId" };
        }

        const inFlight = this.groupScanInFlight.get(gid);
        if (inFlight) return inFlight;
        const last = this.groupScanLastDone.get(gid);
        if (last && shouldSkipRescan(last.at, Date.now())) {
            return last.result;
        }

        const run = this.doScanGroupMembers(gid);
        this.groupScanInFlight.set(gid, run);
        try {
            const result = await run;
            if (result.success) {
                this.groupScanLastDone.set(gid, { at: Date.now(), result });
            }
            return result;
        } finally {
            this.groupScanInFlight.delete(gid);
        }
    }

    private groupScanInFlight = new Map<string, Promise<NativeScanGroupResponse>>();
    private groupScanLastDone = new Map<string, { at: number; result: NativeScanGroupResponse }>();

    private async doScanGroupMembers(gid: string): Promise<NativeScanGroupResponse> {
        const api = this.requireApi();

        try {
            let groupRaw: any = null;
            try {
                const v2Res = await this.getGroupInfoV2(gid, 1, 100);
                groupRaw = v2Res?.gridInfoMap?.[gid] ?? v2Res;
            } catch (v2Err: any) {
                Logger.warn(`[ZaloService] scanGroupMembers getgi/v2 fallback to getmg-v2 for ${gid}: ${v2Err?.message || v2Err}`);
            }

            if (!groupRaw || extractGroupMemberUids(groupRaw).length === 0) {
                const fallbackRes = await api.getGroupInfo(gid);
                const fbData = (fallbackRes as any)?.gridInfoMap?.[gid];
                if (fbData) {
                    groupRaw = groupRaw ? mergeGetGiV2IntoGroupInfo(fbData, groupRaw) : fbData;
                }
            }

            const uids = extractGroupMemberUids(groupRaw);
            const profilesMap: Record<string, any> = {};
            const chunks = chunkMemberIds(uids, 200);

            for (let i = 0; i < chunks.length; i++) {
                const chunk = chunks[i];
                const payloadIds = chunk.map((id) => (id.includes("_") ? id : `${id}_0`));
                // Retry có backoff: fetch failed / rate limit tạm thời là lỗi thường gặp,
                // bỏ qua luôn cả lô = mất tên cả trăm thành viên (đã gặp: 4.579 chunk lỗi/đêm).
                let profiles: Record<string, any> = {};
                for (let attempt = 0; ; attempt++) {
                    try {
                        const memRes: any = await api.getGroupMembersInfo(payloadIds);
                        profiles = memRes?.profiles || memRes?.data?.profiles || {};
                        break;
                    } catch (chunkErr: any) {
                        const delay = chunkRetryDelayMs(attempt + 1);
                        if (delay === null) {
                            Logger.warn(`[ZaloService] scanGroupMembers getGroupMembersInfo chunk ${i + 1}/${chunks.length} error: ${chunkErr?.message || chunkErr}`);
                            break;
                        }
                        await new Promise((r) => setTimeout(r, delay));
                    }
                }
                for (const [k, v] of Object.entries(profiles)) {
                    if (v && typeof v === "object") {
                        const cleanKey = String((v as any).id || k).replace(/_\d+$/, "");
                        profilesMap[cleanKey] = v;
                    }
                }
                if (i + 1 < chunks.length) {
                    await new Promise((r) => setTimeout(r, 80));
                }
            }

            const members = buildScannedGroupMembers(uids, profilesMap, {
                creatorId: groupRaw?.creatorId,
                adminIds: groupRaw?.adminIds,
                currentMems: groupRaw?.currentMems,
            });
            return {
                success: true,
                groupId: gid,
                name: groupRaw?.name || gid,
                avatar: groupRaw?.fullAvt || groupRaw?.avt || "",
                creatorId: String(groupRaw?.creatorId || "").replace(/_\d+$/, ""),
                adminIds: Array.isArray(groupRaw?.adminIds)
                    ? groupRaw.adminIds.map((a: unknown) => String(a ?? "").replace(/_\d+$/, "")).filter(Boolean)
                    : [],
                totalMembers: Math.max(Number(groupRaw?.totalMember ?? 0), members.length),
                members,
            };
        } catch (err: any) {
            Logger.error(`[ZaloService] scanGroupMembers failed for ${gid}: ${err?.message || err}`);
            return {
                success: false,
                groupId: gid,
                totalMembers: 0,
                members: [],
                error: err?.message || String(err),
            };
        }
    }

    public async sendVideo(videoOptions: SendVideoOptions, threadId: string, type?: ThreadType, quote: any = null): Promise<SendVideoResponse> {
        let filesPath: string[] = [];
        try {
            if (!this.api) {
                throw new Error("API not initialized. Please ensure you've called initialize() first.");
            }

            type = convertThreadType(type);
            const quoteParsed = quote ? (typeof quote === 'string' ? JSON.parse(quote) : quote) : null;
            const payload = quoteParsed ? { ...(videoOptions as any), quote: quoteParsed } : videoOptions;
            return await this.requireApi().sendVideo(payload, threadId, type);
        } catch (error: any) {
            throw new Error("Error sending video: " + error.message || error);
        } finally {
            // Xóa các file tạm thời sau khi gửi
            if (filesPath.length > 0) {
                await this.deleteTemporaryFiles(filesPath);
            }
        }
    }

    public async keepAlive(): Promise<KeepAliveResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.keepAlive();
        } catch (error: any) {
            throw new Error("Error keeping alive: " + error.message || error);
        }
    }

    public async leaveGroup(groupId: string, silent: boolean = false): Promise<LeaveGroupResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.leaveGroup(groupId, silent);
        } catch (error) {
            throw error;
        }
    }

    public async forwardMessage(payload: ForwardMessagePayload, threadIds: string[], type?: ThreadType): Promise<ForwardMessageResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        type = convertThreadType(type);
        try {
            return await this.api.forwardMessage(payload, threadIds, type);
        } catch (error) {
            throw error;
        }
    }

    public async sendLink(link: string, threadId: string, type?: ThreadType, quote: any = null, message?: string): Promise<SendLinkResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        const quoteParsed = quote ? (typeof quote === 'string' ? JSON.parse(quote) : quote) : null;
        let payload: SendLinkOptions & { quote?: any } = {
            link
        };
        if (message && message.trim()) payload.msg = message.trim();
        if (quoteParsed) payload.quote = quoteParsed;

        type = convertThreadType(type);
        try {
            return await this.api.sendLink(payload, threadId, type);
        } catch (error) {
            throw error;
        }
    }

    public async pinConversation(pinned: boolean, threadId: string, type?: ThreadType): Promise<SetPinnedConversationsResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.setPinnedConversations(pinned, threadId, type);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Tắt/bật âm cuộc trò chuyện qua Zalo API
     * @param threadId ID hội thoại
     * @param threadType 0=User (mặc định), 1=Group
     * @param duration MuteDuration hoặc giây; undefined = unmute
     * @param action MuteAction.MUTE (1) hoặc MuteAction.UNMUTE (3)
     */
    public async setMute(
        threadId: string,
        threadType: number,
        duration?: MuteDuration | number,
        action: MuteAction = MuteAction.MUTE,
    ): Promise<any> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }
        const type = threadType === 1 ? ThreadType.Group : ThreadType.User;
        try {
            return await this.requireApi().setMute(
                { duration, action },
                threadId,
                type,
            );
        } catch (error) {
            throw error;
        }
    }

    public async getGroupLinkDetail(groupId: string): Promise<GetGroupLinkDetailResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getGroupLinkDetail(groupId);
        } catch (error) {
            throw error;
        }
    }

    public async getGroupLinkInfo(link: string, memberPage: number = 1): Promise<any> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }
        try {
            return await this.requireApi().getGroupLinkInfo({ link, memberPage });
        } catch (error) {
            throw error;
        }
    }

    public async joinGroupLink(link: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized. Please ensure you've called initialize() first.");
        try {
            return await this.requireApi().joinGroupLink(link);
        } catch (error: any) {
            // error code 240 = "Waiting for approve" — join request sent, needs admin approval
            if (error?.code === 240 || error?.message?.includes('Waiting for approve')) {
                return { success: true, pendingApproval: true, errorCode: 240, message: 'Yêu cầu tham gia đã gửi, chờ admin duyệt' };
            }
            throw error;
        }
    }

    public async enableGroupLink(groupId: string): Promise<EnableGroupLinkResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.enableGroupLink(groupId);
        } catch (error) {
            throw error;
        }
    }

    public async disableGroupLink(groupId: string): Promise<DisableGroupLinkResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.disableGroupLink(groupId);
        } catch (error) {
            throw error;
        }
    }

    public async updateGroupSettings(options: string, groupId: string): Promise<UpdateGroupSettingsResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        const parsedOptions: UpdateGroupSettingsOptions = JSON.parse(options);
        try {
            return await this.api.updateGroupSettings(parsedOptions, groupId);
        } catch (error) {
            throw error;
        }
    }

    public async rejectFriendRequest(friendId: string): Promise<RejectFriendRequestResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.rejectFriendRequest(friendId);
        } catch (error) {
            throw error;
        }
    }

    public async getFriendRecommendations(): Promise<any> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }
        try {
            return await this.requireApi().getFriendRecommendations();
        } catch (error) {
            throw error;
        }
    }

    public async getArchivedChatList(): Promise<GetArchivedChatListResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getArchivedChatList();
        } catch (error) {
            throw error;
        }
    }

    public async setHiddenConversations(hidden: any, threadId: string | string[], type?: ThreadType): Promise<SetHiddenConversationsResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        type = convertThreadType(type);
        try {
            return await this.api.setHiddenConversations(hidden == 1, threadId, type);
        } catch (error) {
            throw error;
        }
    }

    public async getFriendRequestStatus(friendId: string): Promise<GetFriendRequestStatusResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getFriendRequestStatus(friendId);
        } catch (error) {
            throw error;
        }
    }

    public async getPinConversations(): Promise<GetPinConversationsResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }
        try {
            return await this.api.getPinConversations();
        } catch (error) {
            throw error;
        }
    }

    public async getLabels(): Promise<any> {
        if (!this.api) throw new Error("API not initialized.");
        try {
            return await this.requireApi().getLabels();
        } catch (error: any) {
            throw new Error("Error getting labels: " + error.message);
        }
    }

    public async updateLabels(labelData: any[], version: number): Promise<any> {
        if (!this.api) throw new Error("API not initialized.");
        try {
            return await this.requireApi().updateLabels({ labelData, version });
        } catch (error: any) {
            throw new Error("Error updating labels: " + error.message);
        }
    }

    public async changeFriendAlias(alias: string, friendId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized.");
        try {
            return await this.requireApi().changeFriendAlias(alias, friendId);
        } catch (error: any) {
            throw new Error("Error changing alias: " + error.message);
        }
    }

    public async getReminder(reminderId: string): Promise<GetReminderResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }
        try {
            return await this.api.getReminder(reminderId);
        } catch (error) {
            throw error;
        }
    }

    public async sendVoice(voiceOptions: SendVoiceOptions, threadId: string, type?: ThreadType, quote: any = null): Promise<SendVoiceResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        const quoteParsed = quote ? (typeof quote === 'string' ? JSON.parse(quote) : quote) : null;
        type = convertThreadType(type);
        try {
            const payload = quoteParsed ? { ...(voiceOptions as any), quote: quoteParsed } : voiceOptions;
            return await this.requireApi().sendVoice(payload, threadId, type);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Upload file âm thanh lên server Zalo
     * Trả về fileUrl để dùng trong sendVoice.voiceUrl
     */
    public async uploadVoiceFile(voicePath: string, threadId: string, type?: ThreadType): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try {
            const threadType = convertThreadType(type);
            const result = await this.api.uploadAttachment([voicePath], threadId, threadType);
            const resp = Array.isArray(result) ? result[0] : result;
            Logger.info(`[ZaloService] uploadVoiceFile raw result: ${JSON.stringify(resp)}`);
            return resp;
        } catch (error: any) {
            throw new Error('uploadVoiceFile error: ' + error.message);
        }
    }

    public async createReminder(reminderOptions: CreateReminderOptions, threadId: string, type?: ThreadType): Promise<CreateReminderResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        type = convertThreadType(type);
        try {
            return await this.api.createReminder(reminderOptions, threadId, type);
        }
        catch (error) {
            throw error;
        }
    }

    public async editReminder(reminderOptions: EditReminderOptions, threadId: string, type?: ThreadType): Promise<EditReminderResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        type = convertThreadType(type);
        try {
            return await this.api.editReminder(reminderOptions, threadId, type);
        } catch (error) {
            throw error;
        }
    }

    public async removeReminder(reminderId: string, threadId: string, type?: ThreadType): Promise<RemoveReminderResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        type = convertThreadType(type);
        try {
            return await this.api.removeReminder(reminderId, threadId, type);
        } catch (error) {
            throw error;
        }
    }

    public async getListReminder(options: ListReminderOptions, threadId: string, type?: ThreadType): Promise<GetListReminderResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        type = convertThreadType(type);
        try {
            return await this.api.getListReminder(options, threadId, type);
        } catch (error) {
            throw error;
        }
    }

    public async getReminderResponses(reminderId: string): Promise<GetReminderResponsesResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getReminderResponses(reminderId);
        } catch (error) {
            throw error;
        }
    }

    public async removeFriendAlias(friendId: string): Promise<RemoveFriendAliasResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.removeFriendAlias(friendId);
        } catch (error) {
            throw error;
        }
    }

    public async removeFriend(friendId: string): Promise<{ success: boolean }> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            await this.api.removeFriend(friendId);
            return { success: true };
        } catch (error) {
            throw error;
        }
    }

    public async undoFriendRequest(friendId: string): Promise<UndoFriendRequestResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.undoFriendRequest(friendId);
        } catch (error) {
            throw error;
        }
    }

    public async getPendingGroupMembers(groupId: string): Promise<GetPendingGroupMembersResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getPendingGroupMembers(groupId);
        } catch (error) {
            throw error;
        }
    }

    public async getSentFriendRequest(): Promise<GetSentFriendRequestResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getSentFriendRequest();
        } catch (error) {
            throw error;
        }
    }

    /**
     * Lấy URL proxy đang được sử dụng cho kết nối Zalo hiện tại (per-account, fail-closed đã xử lý ở ZaloLoginHelper).
     * @returns The proxy URL or null if not assigned
     */
    public getProxyUrl(): string | null {
        try {
            const id = this.zaloId || String(this.auth?.accountId || this.auth?.zalo_id || this.auth?.zaloId || '');
            if (!id) return null;
            const db: any = require('../database/DatabaseService').default.getInstance();
            const row = db.queryOne?.('SELECT proxy_id FROM accounts WHERE zalo_id = ?', [id]);
            const proxyId = row?.proxy_id;
            if (!proxyId) return null;
            const proxy = db.getProxyById?.(proxyId);
            if (!proxy) return null;
            const { buildProxyUrl } = require('../../utils/ProxyHelper');
            return buildProxyUrl(proxy);
        } catch {
            return null;
        }
    }

    /**
     * Gửi ảnh từ local file path
     */
    public async sendImage(filePath: string, threadId: string, type: ThreadType = ThreadType.User, caption?: string, quote: any = null): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try {
            if (!filePath || !fs.existsSync(filePath)) {
                throw new Error('Không tìm thấy tệp ảnh để gửi');
            }
            const threadType = convertThreadType(type);
            const normalizedThreadId = String(threadId || '');
            if (!normalizedThreadId) throw new Error('Thiếu hội thoại nhận ảnh');

            const buffer = fs.readFileSync(filePath);
            const baseName = path.basename(filePath);
            const extension = path.extname(baseName).toLowerCase();
            if (!['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(extension)) {
                throw new Error(`Định dạng ${extension || 'không có phần mở rộng'} không được Zalo gửi dưới dạng ảnh`);
            }

            // zca-js treats GIF separately. Supplying it as an image Buffer
            // makes the upload endpoint receive an invalid image payload.
            if (extension === '.gif') {
                const content: MessageContent = { msg: caption || '', attachments: [filePath] };
                return await this.sendMessage(content as any, normalizedThreadId, threadType, null, quote);
            }

            let width = 0, height = 0;
            try { const dim = imageSize(buffer); width = dim.width ?? 0; height = dim.height ?? 0; } catch {}
            if (!width || !height) {
                throw new Error('Không đọc được kích thước ảnh. Vui lòng dùng JPG, PNG hoặc WebP hợp lệ');
            }
            const attachment: any = {
                data: buffer,
                filename: baseName,
                metadata: { totalSize: buffer.length, width, height },
            };
            const content: MessageContent = { msg: caption || '', attachments: [attachment] };
            return await this.sendMessage(content as any, normalizedThreadId, threadType, null, quote);
        } catch (error: any) {
            throw new Error('sendImage error: ' + error.message);
        }
    }

    /**
     * Upload thumbnail ảnh đại diện của video lên server Zalo
     * Trả về URL để dùng trong sendVideo.thumbnailUrl
     */
    public async uploadVideoThumb(thumbPath: string, threadId: string, type?: ThreadType): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try {
            const threadType = convertThreadType(type);
            const result = await this.api.uploadAttachment([thumbPath], threadId, threadType);
            const resp = Array.isArray(result) ? result[0] : result;
            Logger.info(`[ZaloService] uploadVideoThumb raw result: ${JSON.stringify(resp)}`);
            return resp;
        } catch (error: any) {
            throw new Error('uploadVideoThumb error: ' + error.message);
        }
    }

    /**
     * Upload file video lên server Zalo
     * Trả về fileUrl để dùng trong sendVideo.videoUrl
     */
    public async uploadVideoFile(videoPath: string, threadId: string, type?: ThreadType): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try {
            const threadType = convertThreadType(type);
            const result = await this.api.uploadAttachment([videoPath], threadId, threadType);
            const resp = Array.isArray(result) ? result[0] : result;
            Logger.info(`[ZaloService] uploadVideoFile raw result: ${JSON.stringify(resp)}`);
            return resp;
        } catch (error: any) {
            throw new Error('uploadVideoFile error: ' + error.message);
        }
    }

    /**
     * Gửi nhiều ảnh trong một tin nhắn (dùng groupLayoutId của zca-js)
     */
    public async sendImages(filePaths: string[], threadId: string, type: ThreadType = ThreadType.User, quote: any = null): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        if (!filePaths.length) return [];
        const threadType = convertThreadType(type);
        const normalizedThreadId = String(threadId || '');
        if (!normalizedThreadId) throw new Error('Thiếu hội thoại nhận ảnh');
        // Nếu chỉ 1 ảnh, dùng sendImage thông thường
        if (filePaths.length === 1) return this.sendImage(filePaths[0], normalizedThreadId, threadType, undefined, quote);
        try {
            const attachments = filePaths.map(filePath => {
                if (!filePath || !fs.existsSync(filePath)) throw new Error('Không tìm thấy một trong các tệp ảnh để gửi');
                const buffer = fs.readFileSync(filePath);
                const baseName = path.basename(filePath);
                // zca-js requires filename to contain an extension (`${string}.${string}`)
                const ext = path.extname(baseName) || '.jpg';
                const safeFilename = (path.extname(baseName) ? baseName : `${baseName}${ext}`) as `${string}.${string}`;
                if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext.toLowerCase())) {
                    throw new Error(`Tệp ${baseName} không phải ảnh JPG, PNG hoặc WebP hợp lệ`);
                }
                let width = 0, height = 0;
                try { const dim = imageSize(buffer); width = dim.width ?? 0; height = dim.height ?? 0; } catch {}
                if (!width || !height) throw new Error(`Không đọc được kích thước ảnh ${baseName}`);
                return {
                    data: buffer,
                    filename: safeFilename,
                    metadata: { totalSize: buffer.length, width, height },
                };
            });
            const content: MessageContent = { msg: '', attachments };
            return await this.sendMessage(content as any, normalizedThreadId, threadType, null, quote);
        } catch (error: any) {
            throw new Error('sendImages error: ' + error.message);
        }
    }

    /**
     * Gửi file từ local path
     */
    public async sendFile(filePath: string, threadId: string, type: ThreadType = ThreadType.User, quote: any = null): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try {
            const content: MessageContent = { msg: '', attachments: [filePath] };
            return await this.sendMessage(content as any, threadId, type, null, quote);
        } catch (error: any) {
            throw new Error('sendFile error: ' + error.message);
        }
    }

    /**
     * Lấy lịch sử tin nhắn (group) hoặc trả về rỗng (user - không hỗ trợ trong API)
     */
    public async getMessageHistory(threadId: string, type: number, lastMsgId?: string, count?: number): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        if (type === 1) {
            try {
                return await this.api.getGroupChatHistory(threadId, count ?? 500);
            } catch (error: any) {
                // zca-js có thể throw SyntaxError khi response JSON bị truncated
                if (error instanceof SyntaxError) {
                    throw new Error(`Không thể tải tin nhắn nhóm (lỗi phản hồi từ Zalo): ${error.message}`);
                }
                throw error;
            }
        }
        return { data: [] };
    }

    /**
     * Pin/unpin conversation
     * conversations can be string[], string, or [{threadId, type}] objects
     */
    public async setPinConversations(
        conversations: Array<{ threadId: string; type: number }> | string | string[],
        isPin: boolean
    ): Promise<SetPinnedConversationsResponse> {
        if (!this.api) throw new Error("API not initialized");
        let threadIds: string[];
        let threadType: any = 0; // ThreadType.User default
        if (Array.isArray(conversations) && conversations.length > 0 && typeof conversations[0] === 'object' && conversations[0] !== null) {
            const convObjs = conversations as Array<{ threadId: string; type: number }>;
            threadIds = convObjs.map(c => String(c.threadId));
            threadType = convObjs[0].type ?? 0;
        } else if (Array.isArray(conversations)) {
            threadIds = (conversations as string[]).map(String);
        } else {
            threadIds = [String(conversations)];
        }
        return await this.api.setPinnedConversations(isPin, threadIds, threadType);
    }

    public async getGroupChatHistory(groupId: string, count: number = 500): Promise<GetGroupChatHistoryResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        try {
            return await this.api.getGroupChatHistory(groupId, count);
        } catch (error: any) {
            if (error instanceof SyntaxError) {
                throw new Error(`Không thể tải tin nhắn nhóm (lỗi phản hồi từ Zalo): ${error.message}`);
            }
            throw error;
        }
    }

    public async updateArchivedChatList(isArchived: any, conversationsData: string): Promise<UpdateArchivedChatListResponse> {
         if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        let dataUpdate: UpdateArchivedChatListTarget[] = [],
            conversationArray = JSON.parse(conversationsData);

        conversationArray.forEach((item: any) => {
            dataUpdate.push({
                id: item.id,
                type: item.thread == 1 ? ThreadType.Group : ThreadType.User,
            });
        });

        try {
            return await this.api.updateArchivedChatList(isArchived == 1, dataUpdate);
        } catch (error) {
            throw error;
        }
    }

    public async sendBankCard(payload: string | Object, threadId: string, type: any = ThreadType.User): Promise<SendBankCardResponse> {        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }

        const parsedPayload = typeof payload == 'string' ? JSON.parse(payload) : payload,
            binBank = parsedPayload.binBank || '',
            numAccBank = parsedPayload.numAccBank || '',
            nameAccBank = parsedPayload.nameAccBank || ''
        if (!binBank || !numAccBank) {
            throw new Error("Invalid payload: empty array");
        }

        const finalPayload: SendBankCardPayload = {
            binBank: parseInt(binBank),
            numAccBank,
            nameAccBank,
        }

        try {
            return await this.api.sendBankCard(finalPayload, threadId, type);
        } catch (error) {
            throw error;
        }
    }

    /**
     * Gửi sự kiện đã đọc tin nhắn (seen event) cho Zalo
     */
    /** Báo "đang nhập" cho thread (zca-js `sendTypingEvent(threadId, type)`). Best-effort, không chặn gửi. */
    public async sendTypingEvent(threadId: string, type: any = ThreadType.User): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        return await this.requireApi().sendTypingEvent(threadId, type);
    }

    public async sendSeenEvent(messages: any[], type: any = ThreadType.User): Promise<SendSeenEventResponse> {
        if (!this.api) {
            throw new Error("API not initialized. Please ensure you've called initialize() first.");
        }
        try {
            return await this.api.sendSeenEvent(messages, type);
        } catch (error) {
            throw error;
        }
    }

    public async addGroupDeputy(userId: string | string[], groupId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().addGroupDeputy(userId, groupId); } catch (error) { throw error; }
    }

    public async removeGroupDeputy(userId: string | string[], groupId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().removeGroupDeputy(userId, groupId); } catch (error) { throw error; }
    }

    public async changeGroupOwner(userId: string, groupId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().changeGroupOwner(userId, groupId); } catch (error) { throw error; }
    }

    public async getGroupMembersInfo(groupId: string, memberIds?: string[]): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try {
            const ids = memberIds && memberIds.length > 0 ? memberIds : [groupId];
            return await this.requireApi().getGroupMembersInfo(ids);
        } catch (error) { throw error; }
    }

    public async addGroupBlockedMember(userId: string | string[], groupId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().addGroupBlockedMember(userId, groupId); } catch (error) { throw error; }
    }

    public async removeGroupBlockedMember(userId: string | string[], groupId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().removeGroupBlockedMember(userId, groupId); } catch (error) { throw error; }
    }

    public async getGroupBlockedMember(groupId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().getGroupBlockedMember({}, groupId); } catch (error) { throw error; }
    }

    public async inviteUserToGroups(userId: string, groupIds: string[]): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().inviteUserToGroups(userId, groupIds); } catch (error) { throw error; }
    }

    public async addUnreadMark(threadId: string, type?: ThreadType): Promise<AddUnreadMarkResponse> {
        if (!this.api) throw new Error("API not initialized");
        const t = convertThreadType(type);
        try { return await this.requireApi().addUnreadMark(threadId, t); } catch (error) { throw error; }
    }

    public async removeUnreadMark(threadId: string, type?: ThreadType): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        const t = convertThreadType(type);
        try { return await this.requireApi().removeUnreadMark(threadId, t); } catch (error) { throw error; }
    }

    public async createPoll(options: {
        question: string;
        options: string[];
        expiredTime?: number;
        allowMultiChoices?: boolean;
        allowAddNewOption?: boolean;
        hideVotePreview?: boolean;
        isAnonymous?: boolean;
    }, groupId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().createPoll(options, groupId); } catch (error) { throw error; }
    }

    public async getPollDetail(pollId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().getPollDetail(Number(pollId)); } catch (error) { throw error; }
    }

    public async lockPoll(pollId: number): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().lockPoll(pollId); } catch (error) { throw error; }
    }

    public async doVotePoll(pollId: number, optionIds: number[]): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().votePoll(pollId, optionIds); } catch (error) { throw error; }
    }

    public async addPollOption(pollId: number, option: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try {
            return await this.requireApi().addPollOptions({
                pollId,
                options: [{ voted: false, content: option }],
                votedOptionIds: [],
            });
        } catch (error) { throw error; }
    }

    // ─── Tin nhắn nhanh ──────────────────────────────────────────────────────
    public async getQuickMessageList(): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().getQuickMessageList(); } catch (error) { throw error; }
    }

    public async addQuickMessage(payload: { keyword: string; title: string; mediaPath?: string }): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try {
            const addPayload: any = { keyword: payload.keyword, title: payload.title };
            if (payload.mediaPath) addPayload.media = payload.mediaPath;
            return await this.requireApi().addQuickMessage(addPayload);
        } catch (error) { throw error; }
    }

    public async updateQuickMessage(payload: { keyword: string; title: string; mediaPath?: string }, itemId: number): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try {
            const updatePayload: any = { keyword: payload.keyword, title: payload.title };
            if (payload.mediaPath) updatePayload.media = payload.mediaPath;
            return await this.requireApi().updateQuickMessage(updatePayload, itemId);
        } catch (error) { throw error; }
    }

    public async removeQuickMessage(itemIds: number | number[]): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().removeQuickMessage(itemIds); } catch (error) { throw error; }
    }

    // ─── Ghi chú nhóm ────────────────────────────────────────────────────────
    public async createNote(options: { title: string; pinAct?: boolean }, groupId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().createNote(options, groupId); } catch (error) { throw error; }
    }

    public async editNote(options: { title: string; topicId: string; pinAct?: boolean }, groupId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().editNote(options, groupId); } catch (error) { throw error; }
    }

    // ─── Phê duyệt thành viên nhóm ───────────────────────────────────────────
    public async reviewPendingMemberRequest(payload: any, groupId: string): Promise<any> {
        if (!this.api) throw new Error("API not initialized");
        try { return await this.requireApi().reviewPendingMemberRequest(payload, groupId); } catch (error) { throw error; }
    }
}

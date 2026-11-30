import { axiosInstance } from "@/lib/axios";
import type {
  InboxDTO,
  RecordMessageInput,
} from "../validators/notification.schema";

export async function FetchInbox(): Promise<InboxDTO> {
  const { data } = await axiosInstance.get<InboxDTO>("/api/v1/notifications");
  return data;
}

export async function RecordMessage(input: RecordMessageInput): Promise<void> {
  await axiosInstance.post("/api/v1/notifications", input);
}

export async function MarkNotificationsRead(ids: string[]): Promise<void> {
  await axiosInstance.post("/api/v1/notifications/read", { ids });
}

export async function ClearNotifications(ids: string[]): Promise<void> {
  await axiosInstance.post("/api/v1/notifications/clear", { ids });
}

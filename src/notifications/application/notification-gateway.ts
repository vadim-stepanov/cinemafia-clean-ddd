export interface Notification {
  userId: string;
  subject: string;
  body: string;
}

// Output port for the emulated notification channel. The logging adapter and a
// real channel (email/push) are interchangeable by a DI rebind.
export abstract class NotificationGateway {
  abstract send(notification: Notification): Promise<void>;
}

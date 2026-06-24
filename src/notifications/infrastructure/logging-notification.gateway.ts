import { Injectable, Logger } from "@nestjs/common";
import { Notification, NotificationGateway } from "../application/notification-gateway";

/**
 * Demo-boundary: emulated notification channel. Logs the "delivery" instead of
 * sending anything. Swappable for a real channel by a DI rebind.
 */
@Injectable()
export class LoggingNotificationGateway extends NotificationGateway {
  private readonly logger = new Logger("Notifications");

  send(notification: Notification): Promise<void> {
    this.logger.log(`→ ${notification.userId}: ${notification.subject} — ${notification.body}`);
    return Promise.resolve();
  }
}

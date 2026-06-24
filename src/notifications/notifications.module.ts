import { Module } from "@nestjs/common";
import { NotificationGateway } from "./application/notification-gateway";
import { LoggingNotificationGateway } from "./infrastructure/logging-notification.gateway";
import { NotificationsListener } from "./infrastructure/notifications.listener";

// Reactive context: no controller, no tables. Listens for domain events and emits
// notifications through the emulated channel.
@Module({
  providers: [
    { provide: NotificationGateway, useClass: LoggingNotificationGateway },
    NotificationsListener,
  ],
})
export class NotificationsModule {}

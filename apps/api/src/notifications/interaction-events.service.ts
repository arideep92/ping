import { Injectable } from '@nestjs/common';
import type { NotificationEventPayload } from '@ping/shared';

@Injectable()
export class InteractionEventsService {
  private readonly listeners: Array<(event: NotificationEventPayload) => void | Promise<void>> = [];

  onInteraction(listener: (event: NotificationEventPayload) => void | Promise<void>): void {
    this.listeners.push(listener);
  }

  async emitInteraction(event: NotificationEventPayload): Promise<void> {
    // Never generate notifications for self-interactions
    if (event.actorId === event.recipientId) {
      return;
    }

    for (const listener of this.listeners) {
      await listener(event);
    }
  }
}

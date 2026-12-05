import { z } from "zod";
import { AssetDraft, AssetLife, AssetPatch, Condition, OrderPatch, IssueDraft, Priority, Repeat } from "./schemas";
import { ControlPlanDraft, ControlResultValue } from "./controls";
import { LocationInput, LocationPatch, SiteDraft } from "./site";
import { AbsenceDraft, AreaEventDraft, ContactDraft, StockItemDraft } from "./operations";

/**
 * Befehle: das Einzige, was ein Gerät an den Server schickt (ADR 0020).
 * Gerät und Server führen denselben Befehl mit derselben Funktion aus (`execute` in engine.ts);
 * der Server vertraut keinem Zustand vom Gerät, nur dem Befehl, und prüft ihn hier als unbekannte Eingabe.
 */
const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, "Kennung ungültig");
const version = z.number().int().min(0);
const iso = z.string().datetime({ offset: true });
const reason = z.string().trim().min(1).max(2000);

export const OrderActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("assign"), ownerId: id }),
  z.object({ type: z.literal("start") }),
  z.object({ type: z.literal("block"), reason, contactId: id.nullable().optional(), until: iso.nullable().optional() }),
  z.object({ type: z.literal("unblock") }),
  z.object({ type: z.literal("submit"), summary: z.string().max(4000), evidencePhotoIds: z.array(id).max(10).optional() }),
  z.object({ type: z.literal("complete"), summary: z.string().max(4000).optional() }),
  z.object({ type: z.literal("approve") }),
  z.object({ type: z.literal("reject"), reason }),
  z.object({ type: z.literal("reopen"), reason }),
  z.object({ type: z.literal("cancel"), reason }),
]);

export const OrderDraft = z.object({
  title: z.string().trim().min(1, "Titel fehlt").max(200),
  priority: Priority,
  ownerId: id.nullable(),
  dueAt: iso.nullable(),
  repeat: Repeat.nullable().optional(),
});
export type OrderDraft = z.infer<typeof OrderDraft>;
export const NewOrderDraft = OrderDraft.extend({ locationId: id, assetId: id.nullable() });
export type NewOrderDraft = z.infer<typeof NewOrderDraft>;

export const ResultCommand = z.object({
  itemId: z.string().min(1).max(64),
  result: ControlResultValue,
  note: z.string().max(2000).nullable(),
  value: z.number().finite().nullable().optional(),
  photoIds: z.array(id).max(10),
});
export type ResultCommand = z.infer<typeof ResultCommand>;

export const Command = z.discriminatedUnion("type", [
  z.object({ type: z.literal("site.create"), draft: SiteDraft }),
  z.object({ type: z.literal("location.aliases"), locationId: id, expectedVersion: version, aliases: z.array(z.string().max(60)).max(10) }),
  z.object({ type: z.literal("location.reportToken"), locationId: id, expectedVersion: version, token: z.string().regex(/^[A-Za-z0-9]{20,64}$/).nullable() }),
  z.object({ type: z.literal("location.create"), input: LocationInput }),
  z.object({ type: z.literal("location.update"), locationId: id, expectedVersion: version, patch: LocationPatch }),
  z.object({ type: z.literal("org.settings"), expectedVersion: version, dayEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(), name: z.string().trim().min(2).max(120).optional() }),
  z.object({ type: z.literal("asset.create"), draft: AssetDraft, qrToken: z.string().regex(/^[A-Za-z0-9]{16,64}$/) }),
  z.object({ type: z.literal("asset.assess"), assetId: id, expectedVersion: version, condition: Condition, note: z.string().max(2000).nullable() }),
  z.object({ type: z.literal("asset.life"), assetId: id, expectedVersion: version, life: AssetLife }),
  z.object({ type: z.literal("asset.edit"), assetId: id, expectedVersion: version, patch: AssetPatch }),
  z.object({ type: z.literal("order.edit"), orderId: id, expectedVersion: version, patch: OrderPatch }),
  z.object({ type: z.literal("photo.add"), photoId: id, mime: z.enum(["image/jpeg", "image/webp", "image/png"]), size: z.number().int().min(1).max(10_485_760) }),
  z.object({
    type: z.literal("issue.create"), draft: IssueDraft, photoIds: z.array(id).max(10),
    reporterContact: z.string().trim().max(120).nullable().optional(), statusToken: z.string().regex(/^[A-Za-z0-9]{20,64}$/).nullable().optional(),
  }),
  z.object({ type: z.literal("issue.dismiss"), issueId: id, reason }),
  z.object({ type: z.literal("issue.convert"), issueId: id, draft: OrderDraft }),
  z.object({ type: z.literal("order.create"), draft: NewOrderDraft }),
  z.object({ type: z.literal("order.transition"), orderId: id, expectedVersion: version, action: OrderActionSchema, photoIds: z.array(id).max(10) }),
  z.object({ type: z.literal("order.repeat"), orderId: id, expectedVersion: version, repeat: Repeat.nullable() }),
  z.object({ type: z.literal("control.planCreate"), draft: ControlPlanDraft }),
  z.object({ type: z.literal("control.planUpdate"), planId: id, expectedVersion: version, draft: ControlPlanDraft, active: z.boolean().optional() }),
  z.object({ type: z.literal("control.planPause"), planId: id, expectedVersion: version, until: iso.nullable() }),
  z.object({
    type: z.literal("control.complete"), planId: id, expectedVersion: version, results: z.array(ResultCommand).max(200),
    note: z.string().trim().max(2000).nullable().optional(), minutes: z.number().int().min(1).max(10_000).nullable().optional(),
  }),
  z.object({ type: z.literal("contact.create"), draft: ContactDraft }),
  z.object({ type: z.literal("contact.update"), contactId: id, expectedVersion: version, draft: ContactDraft, archived: z.boolean().optional() }),
  z.object({ type: z.literal("stock.create"), draft: StockItemDraft }),
  z.object({ type: z.literal("stock.edit"), itemId: id, expectedVersion: version, draft: StockItemDraft.omit({ quantity: true }), archived: z.boolean().optional() }),
  z.object({ type: z.literal("stock.move"), itemId: id, reason: z.enum(["take", "add"]), amount: z.number().finite().positive().max(1_000_000), orderId: id.nullable() }),
  z.object({ type: z.literal("stock.count"), itemId: id, expectedVersion: version, quantity: z.number().finite().min(0).max(1_000_000) }),
  z.object({ type: z.literal("absence.create"), draft: AbsenceDraft }),
  z.object({ type: z.literal("absence.end"), absenceId: id, expectedVersion: version }),
  z.object({ type: z.literal("event.create"), draft: AreaEventDraft }),
  z.object({ type: z.literal("event.update"), eventId: id, expectedVersion: version, draft: AreaEventDraft }),
  z.object({ type: z.literal("event.delete"), eventId: id, expectedVersion: version }),
]);
export type Command = z.infer<typeof Command>;
export type CommandType = Command["type"];

/** Befehle, die das Gerät nie mit Zustand anderer Geräte vermischt: Differenzen statt Stände (offline verträglich). */
export const commutative: ReadonlySet<CommandType> = new Set(["stock.move", "photo.add", "issue.create"]);

export const AbsenceDraftSchema = AbsenceDraft;

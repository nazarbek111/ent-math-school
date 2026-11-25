import type { PlanId } from "@/lib/plans";

/**
 * Интерфейс онлайн-оплаты (этап 4). Реализации пока НЕТ — это намеренно:
 * тарифы выдаёт админ вручную (admin-actions.grantPlanAction → subscriptions.grantPlan).
 *
 * Когда будет провайдер (Kaspi и др.), он должен:
 *  1. createCheckout — создать счёт на сумму из PLAN_PRICES_KZT и вернуть ссылку на оплату;
 *  2. parseWebhook — проверить подпись провайдера и вернуть подтверждённый платёж.
 * После подтверждения вызывается grantPlan(userId, plan, дата) с source «manual»
 * (или отдельный source «payment», когда понадобится разделить в отчётах).
 * Секреты провайдера — только в env, в клиент не отдавать.
 */
export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: { userId: string; plan: PlanId; amountKzt: number; returnUrl: string }): Promise<{ orderId: string; redirectUrl: string }>;
  /** null — запрос не относится к платежу или подпись не сошлась. Суммы и тариф сверять с заказом. */
  parseWebhook(request: Request): Promise<{ orderId: string; userId: string; plan: PlanId; paid: boolean } | null>;
}

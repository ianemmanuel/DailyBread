import type * as Db from "@repo/db"
import type * as Mirror from "@repo/types/enums"

/*
 * Compile-time agreement between Prisma enums and their hand-written mirrors
 * in @repo/types/enums (frontends import the mirror so they never depend on
 * the database package — ADR-0003).
 *
 * Nothing runs. If a value is added, renamed or removed on one side only,
 * `pnpm check-types` fails here naming the enum. The mirrors take three forms
 * (TS enum, const object, string union); `${T}` turns each into its values.
 *
 * Adding a mirror: add a line. Adding a Prisma enum that a frontend needs:
 * mirror it in @repo/types/enums and add a line.
 */

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type Values<T> = T extends string | number ? `${T}` : never
type Agrees<P, M> = Same<Values<P>, Values<M>>

export const ENUM_MIRRORS_AGREE: {
  AdminReviewAvailability     : Agrees<Db.AdminReviewAvailability, Mirror.AdminReviewAvailability>
  AdminScopeType              : Agrees<Db.AdminScopeType, Mirror.AdminScopeType>
  AdminUserStatus             : Agrees<Db.AdminUserStatus, Mirror.AdminUserStatus>
  BankVerificationMode        : Agrees<Db.BankVerificationMode, Mirror.BankVerificationMode>
  ConsumerStatus              : Agrees<Db.ConsumerStatus, Mirror.ConsumerStatus>
  CountryFinancialConfigStatus: Agrees<Db.CountryFinancialConfigStatus, Mirror.CountryFinancialConfigStatus>
  CountryProviderAccountStatus: Agrees<Db.CountryProviderAccountStatus, Mirror.CountryProviderAccountStatus>
  DocumentScope               : Agrees<Db.DocumentScope, Mirror.DocumentScope>
  DocumentStatus              : Agrees<Db.DocumentStatus, Mirror.DocumentStatus>
  DocumentTypeStatus          : Agrees<Db.DocumentTypeStatus, Mirror.DocumentTypeStatus>
  FinanceReferenceStatus      : Agrees<Db.FinanceReferenceStatus, Mirror.FinanceReferenceStatus>
  GeoStatus                   : Agrees<Db.GeoStatus, Mirror.GeoStatus>
  MarketSignalStatus          : Agrees<Db.MarketSignalStatus, Mirror.MarketSignalStatus>
  MarketSignalType            : Agrees<Db.MarketSignalType, Mirror.MarketSignalType>
  MerchantApplicationStatus   : Agrees<Db.MerchantApplicationStatus, Mirror.MerchantApplicationStatus>
  MerchantStatus              : Agrees<Db.MerchantStatus, Mirror.MerchantStatus>
  MerchantTypeStatus          : Agrees<Db.MerchantTypeStatus, Mirror.MerchantTypeStatus>
  PaymentEnvironment          : Agrees<Db.PaymentEnvironment, Mirror.PaymentEnvironment>
  PaymentProviderCapability   : Agrees<Db.PaymentProviderCapability, Mirror.PaymentProviderCapability>
  ProviderWebhookEventStatus  : Agrees<Db.ProviderWebhookEventStatus, Mirror.ProviderWebhookEventStatus>
  ServiceAreaMode             : Agrees<Db.ServiceAreaMode, Mirror.ServiceAreaMode>
  ZoneLevel                   : Agrees<Db.ZoneLevel, Mirror.ZoneLevel>
  ZoneOperationalStatus       : Agrees<Db.ZoneOperationalStatus, Mirror.ZoneOperationalStatus>
} = {
  AdminReviewAvailability     : true,
  AdminScopeType              : true,
  AdminUserStatus             : true,
  BankVerificationMode        : true,
  ConsumerStatus              : true,
  CountryFinancialConfigStatus: true,
  CountryProviderAccountStatus: true,
  DocumentScope               : true,
  DocumentStatus              : true,
  DocumentTypeStatus          : true,
  FinanceReferenceStatus      : true,
  GeoStatus                   : true,
  MarketSignalStatus          : true,
  MarketSignalType            : true,
  MerchantApplicationStatus   : true,
  MerchantStatus              : true,
  MerchantTypeStatus          : true,
  PaymentEnvironment          : true,
  PaymentProviderCapability   : true,
  ProviderWebhookEventStatus  : true,
  ServiceAreaMode             : true,
  ZoneLevel                   : true,
  ZoneOperationalStatus       : true,
}

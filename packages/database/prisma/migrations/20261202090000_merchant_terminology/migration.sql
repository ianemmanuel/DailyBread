-- Merchant terminology (ADR-0001, ADR-0002).
--
-- "Vendor" becomes "Merchant" in the physical schema. Every statement is a
-- RENAME, so rows, keys, foreign keys, indexes, CHECKs and grants are kept;
-- nothing is dropped or copied. Generated from the live catalog with the
-- mapping vendor->merchant / Vendor->Merchant / VENDOR->MERCHANT, then
-- reviewed. Order: enum values (old type names), enum types, columns,
-- constraints and indexes (old table names), tables last.
--
-- Prisma-client defaults (@default(uuid()), @updatedAt) are unaffected: they
-- never existed in Postgres.

-- 1. Enum values
ALTER TYPE "DiscountFunding" RENAME VALUE 'VENDOR' TO 'MERCHANT';
ALTER TYPE "DocumentScope" RENAME VALUE 'VENDOR' TO 'MERCHANT';
ALTER TYPE "MarketSignalType" RENAME VALUE 'VENDOR_INTEREST' TO 'MERCHANT_INTEREST';
ALTER TYPE "TaxRemitter" RENAME VALUE 'VENDOR' TO 'MERCHANT';

-- 2. Enum types
ALTER TYPE "VendorApplicationStatus" RENAME TO "MerchantApplicationStatus";
ALTER TYPE "VendorNotificationType" RENAME TO "MerchantNotificationType";
ALTER TYPE "VendorStatus" RENAME TO "MerchantStatus";
ALTER TYPE "VendorTypeStatus" RENAME TO "MerchantTypeStatus";

-- 3. Columns
ALTER TABLE "Country" RENAME COLUMN "readyForVendorOnboarding" TO "readyForMerchantOnboarding";
ALTER TABLE "Country" RENAME COLUMN "vendorOnboardingReadyAt" TO "merchantOnboardingReadyAt";
ALTER TABLE "Country" RENAME COLUMN "vendorOnboardingReadyById" TO "merchantOnboardingReadyById";
ALTER TABLE "Discount" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "DocumentTypeVendorType" RENAME COLUMN "vendorTypeId" TO "merchantTypeId";
ALTER TABLE "MarketSignal" RENAME COLUMN "vendorAccountId" TO "merchantAccountId";
ALTER TABLE "Meal" RENAME COLUMN "vendorUpdatedAt" TO "merchantUpdatedAt";
ALTER TABLE "MealPlan" RENAME COLUMN "vendorUpdatedAt" TO "merchantUpdatedAt";
ALTER TABLE "Menu" RENAME COLUMN "vendorUpdatedAt" TO "merchantUpdatedAt";
ALTER TABLE "MenuItem" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "MenuItem" RENAME COLUMN "vendorUpdatedAt" TO "merchantUpdatedAt";
ALTER TABLE "MenuSection" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "ModifierGroup" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "ModifierGroup" RENAME COLUMN "vendorUpdatedAt" TO "merchantUpdatedAt";
ALTER TABLE "Outlet" RENAME COLUMN "vendorDisabledAt" TO "merchantDisabledAt";
ALTER TABLE "Outlet" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "Outlet" RENAME COLUMN "vendorUpdatedAt" TO "merchantUpdatedAt";
ALTER TABLE "OutletDocumentInheritance" RENAME COLUMN "vendorDocumentId" TO "merchantDocumentId";
ALTER TABLE "VendorAccount" RENAME COLUMN "otherVendorType" TO "otherMerchantType";
ALTER TABLE "VendorAccount" RENAME COLUMN "vendorTypeId" TO "merchantTypeId";
ALTER TABLE "VendorAppeal" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "VendorApplication" RENAME COLUMN "otherVendorType" TO "otherMerchantType";
ALTER TABLE "VendorApplication" RENAME COLUMN "vendorTypeId" TO "merchantTypeId";
ALTER TABLE "VendorCommissionRateHistory" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "VendorComplianceCase" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "VendorComplianceWaiver" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "VendorDocument" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "VendorNotification" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "VendorPayoutAccount" RENAME COLUMN "vendorId" TO "merchantId";
ALTER TABLE "VendorProfile" RENAME COLUMN "vendorAccountId" TO "merchantAccountId";
ALTER TABLE "VendorProfileCuisine" RENAME COLUMN "vendorProfileId" TO "merchantProfileId";
ALTER TABLE "VendorProfileDietaryTag" RENAME COLUMN "vendorProfileId" TO "merchantProfileId";
ALTER TABLE "VendorTypeCountry" RENAME COLUMN "vendorTypeId" TO "merchantTypeId";

-- 4. Constraints (renaming a primary-key or unique constraint renames its index)
ALTER TABLE "Discount" RENAME CONSTRAINT "Discount_vendorId_fkey" TO "Discount_merchantId_fkey";
ALTER TABLE "DocumentTypeVendorType" RENAME CONSTRAINT "DocumentTypeVendorType_documentTypeId_fkey" TO "DocumentTypeMerchantType_documentTypeId_fkey";
ALTER TABLE "DocumentTypeVendorType" RENAME CONSTRAINT "DocumentTypeVendorType_pkey" TO "DocumentTypeMerchantType_pkey";
ALTER TABLE "DocumentTypeVendorType" RENAME CONSTRAINT "DocumentTypeVendorType_vendorTypeId_fkey" TO "DocumentTypeMerchantType_merchantTypeId_fkey";
ALTER TABLE "MarketSignal" RENAME CONSTRAINT "MarketSignal_vendorAccountId_fkey" TO "MarketSignal_merchantAccountId_fkey";
ALTER TABLE "MenuItem" RENAME CONSTRAINT "MenuItem_vendorId_fkey" TO "MenuItem_merchantId_fkey";
ALTER TABLE "MenuSection" RENAME CONSTRAINT "MenuSection_vendorId_fkey" TO "MenuSection_merchantId_fkey";
ALTER TABLE "ModifierGroup" RENAME CONSTRAINT "ModifierGroup_vendorId_fkey" TO "ModifierGroup_merchantId_fkey";
ALTER TABLE "Outlet" RENAME CONSTRAINT "Outlet_vendorId_fkey" TO "Outlet_merchantId_fkey";
ALTER TABLE "OutletDocumentInheritance" RENAME CONSTRAINT "OutletDocumentInheritance_vendorDocumentId_fkey" TO "OutletDocumentInheritance_merchantDocumentId_fkey";
ALTER TABLE "VendorAccount" RENAME CONSTRAINT "VendorAccount_applicationId_fkey" TO "MerchantAccount_applicationId_fkey";
ALTER TABLE "VendorAccount" RENAME CONSTRAINT "VendorAccount_countryId_fkey" TO "MerchantAccount_countryId_fkey";
ALTER TABLE "VendorAccount" RENAME CONSTRAINT "VendorAccount_pkey" TO "MerchantAccount_pkey";
ALTER TABLE "VendorAccount" RENAME CONSTRAINT "VendorAccount_userId_fkey" TO "MerchantAccount_userId_fkey";
ALTER TABLE "VendorAccount" RENAME CONSTRAINT "VendorAccount_vendorTypeId_fkey" TO "MerchantAccount_merchantTypeId_fkey";
ALTER TABLE "VendorAppeal" RENAME CONSTRAINT "VendorAppeal_applicationId_fkey" TO "MerchantAppeal_applicationId_fkey";
ALTER TABLE "VendorAppeal" RENAME CONSTRAINT "VendorAppeal_pkey" TO "MerchantAppeal_pkey";
ALTER TABLE "VendorAppeal" RENAME CONSTRAINT "VendorAppeal_vendorId_fkey" TO "MerchantAppeal_merchantId_fkey";
ALTER TABLE "VendorApplication" RENAME CONSTRAINT "VendorApplication_countryId_fkey" TO "MerchantApplication_countryId_fkey";
ALTER TABLE "VendorApplication" RENAME CONSTRAINT "VendorApplication_pkey" TO "MerchantApplication_pkey";
ALTER TABLE "VendorApplication" RENAME CONSTRAINT "VendorApplication_userId_fkey" TO "MerchantApplication_userId_fkey";
ALTER TABLE "VendorApplication" RENAME CONSTRAINT "VendorApplication_vendorTypeId_fkey" TO "MerchantApplication_merchantTypeId_fkey";
ALTER TABLE "VendorCommissionConfig" RENAME CONSTRAINT "VendorCommissionConfig_pkey" TO "MerchantCommissionConfig_pkey";
ALTER TABLE "VendorCommissionRateHistory" RENAME CONSTRAINT "VendorCommissionRateHistory_pkey" TO "MerchantCommissionRateHistory_pkey";
ALTER TABLE "VendorCommissionRateHistory" RENAME CONSTRAINT "VendorCommissionRateHistory_vendorId_fkey" TO "MerchantCommissionRateHistory_merchantId_fkey";
ALTER TABLE "VendorComplianceCase" RENAME CONSTRAINT "VendorComplianceCase_documentTypeId_fkey" TO "MerchantComplianceCase_documentTypeId_fkey";
ALTER TABLE "VendorComplianceCase" RENAME CONSTRAINT "VendorComplianceCase_pkey" TO "MerchantComplianceCase_pkey";
ALTER TABLE "VendorComplianceCase" RENAME CONSTRAINT "VendorComplianceCase_vendorId_fkey" TO "MerchantComplianceCase_merchantId_fkey";
ALTER TABLE "VendorComplianceWaiver" RENAME CONSTRAINT "VendorComplianceWaiver_documentTypeId_fkey" TO "MerchantComplianceWaiver_documentTypeId_fkey";
ALTER TABLE "VendorComplianceWaiver" RENAME CONSTRAINT "VendorComplianceWaiver_pkey" TO "MerchantComplianceWaiver_pkey";
ALTER TABLE "VendorComplianceWaiver" RENAME CONSTRAINT "VendorComplianceWaiver_vendorId_fkey" TO "MerchantComplianceWaiver_merchantId_fkey";
ALTER TABLE "VendorDocument" RENAME CONSTRAINT "VendorDocument_applicationId_fkey" TO "MerchantDocument_applicationId_fkey";
ALTER TABLE "VendorDocument" RENAME CONSTRAINT "VendorDocument_documentTypeId_fkey" TO "MerchantDocument_documentTypeId_fkey";
ALTER TABLE "VendorDocument" RENAME CONSTRAINT "VendorDocument_payoutAccountId_fkey" TO "MerchantDocument_payoutAccountId_fkey";
ALTER TABLE "VendorDocument" RENAME CONSTRAINT "VendorDocument_pkey" TO "MerchantDocument_pkey";
ALTER TABLE "VendorDocument" RENAME CONSTRAINT "VendorDocument_vendorId_fkey" TO "MerchantDocument_merchantId_fkey";
ALTER TABLE "VendorNotification" RENAME CONSTRAINT "VendorNotification_pkey" TO "MerchantNotification_pkey";
ALTER TABLE "VendorNotification" RENAME CONSTRAINT "VendorNotification_vendorId_fkey" TO "MerchantNotification_merchantId_fkey";
ALTER TABLE "VendorPayoutAccount" RENAME CONSTRAINT "VendorPayoutAccount_countryPaymentMethodId_fkey" TO "MerchantPayoutAccount_countryPaymentMethodId_fkey";
ALTER TABLE "VendorPayoutAccount" RENAME CONSTRAINT "VendorPayoutAccount_pkey" TO "MerchantPayoutAccount_pkey";
ALTER TABLE "VendorPayoutAccount" RENAME CONSTRAINT "VendorPayoutAccount_vendorId_fkey" TO "MerchantPayoutAccount_merchantId_fkey";
ALTER TABLE "VendorProfile" RENAME CONSTRAINT "VendorProfile_pkey" TO "MerchantProfile_pkey";
ALTER TABLE "VendorProfile" RENAME CONSTRAINT "VendorProfile_primaryCuisineId_fkey" TO "MerchantProfile_primaryCuisineId_fkey";
ALTER TABLE "VendorProfile" RENAME CONSTRAINT "VendorProfile_vendorAccountId_fkey" TO "MerchantProfile_merchantAccountId_fkey";
ALTER TABLE "VendorProfileCuisine" RENAME CONSTRAINT "VendorProfileCuisine_cuisineId_fkey" TO "MerchantProfileCuisine_cuisineId_fkey";
ALTER TABLE "VendorProfileCuisine" RENAME CONSTRAINT "VendorProfileCuisine_pkey" TO "MerchantProfileCuisine_pkey";
ALTER TABLE "VendorProfileCuisine" RENAME CONSTRAINT "VendorProfileCuisine_vendorProfileId_fkey" TO "MerchantProfileCuisine_merchantProfileId_fkey";
ALTER TABLE "VendorProfileDietaryTag" RENAME CONSTRAINT "VendorProfileDietaryTag_dietaryTagId_fkey" TO "MerchantProfileDietaryTag_dietaryTagId_fkey";
ALTER TABLE "VendorProfileDietaryTag" RENAME CONSTRAINT "VendorProfileDietaryTag_pkey" TO "MerchantProfileDietaryTag_pkey";
ALTER TABLE "VendorProfileDietaryTag" RENAME CONSTRAINT "VendorProfileDietaryTag_vendorProfileId_fkey" TO "MerchantProfileDietaryTag_merchantProfileId_fkey";
ALTER TABLE "VendorType" RENAME CONSTRAINT "VendorType_pkey" TO "MerchantType_pkey";
ALTER TABLE "VendorTypeCountry" RENAME CONSTRAINT "VendorTypeCountry_countryId_fkey" TO "MerchantTypeCountry_countryId_fkey";
ALTER TABLE "VendorTypeCountry" RENAME CONSTRAINT "VendorTypeCountry_pkey" TO "MerchantTypeCountry_pkey";
ALTER TABLE "VendorTypeCountry" RENAME CONSTRAINT "VendorTypeCountry_vendorTypeId_fkey" TO "MerchantTypeCountry_merchantTypeId_fkey";
ALTER TABLE "VendorUser" RENAME CONSTRAINT "VendorUser_pkey" TO "MerchantUser_pkey";

-- 5. Indexes not backing a constraint
ALTER INDEX "Discount_vendorId_idx" RENAME TO "Discount_merchantId_idx";
ALTER INDEX "Discount_vendorId_name_key" RENAME TO "Discount_merchantId_name_key";
ALTER INDEX "DocumentTypeVendorType_documentTypeId_idx" RENAME TO "DocumentTypeMerchantType_documentTypeId_idx";
ALTER INDEX "DocumentTypeVendorType_documentTypeId_vendorTypeId_key" RENAME TO "DocumentTypeMerchantType_documentTypeId_merchantTypeId_key";
ALTER INDEX "DocumentTypeVendorType_vendorTypeId_idx" RENAME TO "DocumentTypeMerchantType_merchantTypeId_idx";
ALTER INDEX "MenuItem_vendorId_idx" RENAME TO "MenuItem_merchantId_idx";
ALTER INDEX "MenuItem_vendorId_name_live_key" RENAME TO "MenuItem_merchantId_name_live_key";
ALTER INDEX "MenuSection_vendorId_idx" RENAME TO "MenuSection_merchantId_idx";
ALTER INDEX "MenuSection_vendorId_name_live_key" RENAME TO "MenuSection_merchantId_name_live_key";
ALTER INDEX "ModifierGroup_vendorId_idx" RENAME TO "ModifierGroup_merchantId_idx";
ALTER INDEX "OutletDocumentInheritance_vendorDocumentId_idx" RENAME TO "OutletDocumentInheritance_merchantDocumentId_idx";
ALTER INDEX "Outlet_vendorId_idx" RENAME TO "Outlet_merchantId_idx";
ALTER INDEX "Outlet_vendorId_name_key" RENAME TO "Outlet_merchantId_name_key";
ALTER INDEX "VendorAccount_applicationId_key" RENAME TO "MerchantAccount_applicationId_key";
ALTER INDEX "VendorAccount_businessEmail_idx" RENAME TO "MerchantAccount_businessEmail_idx";
ALTER INDEX "VendorAccount_businessEmail_key" RENAME TO "MerchantAccount_businessEmail_key";
ALTER INDEX "VendorAccount_businessPhone_countryId_key" RENAME TO "MerchantAccount_businessPhone_countryId_key";
ALTER INDEX "VendorAccount_companyRegNumber_countryId_key" RENAME TO "MerchantAccount_companyRegNumber_countryId_key";
ALTER INDEX "VendorAccount_countryId_idx" RENAME TO "MerchantAccount_countryId_idx";
ALTER INDEX "VendorAccount_countryId_status_idx" RENAME TO "MerchantAccount_countryId_status_idx";
ALTER INDEX "VendorAccount_createdAt_idx" RENAME TO "MerchantAccount_createdAt_idx";
ALTER INDEX "VendorAccount_deletedAt_idx" RENAME TO "MerchantAccount_deletedAt_idx";
ALTER INDEX "VendorAccount_status_idx" RENAME TO "MerchantAccount_status_idx";
ALTER INDEX "VendorAccount_taxRegistrationNumber_countryId_key" RENAME TO "MerchantAccount_taxRegistrationNumber_countryId_key";
ALTER INDEX "VendorAccount_userId_idx" RENAME TO "MerchantAccount_userId_idx";
ALTER INDEX "VendorAccount_userId_key" RENAME TO "MerchantAccount_userId_key";
ALTER INDEX "VendorAppeal_applicationId_idx" RENAME TO "MerchantAppeal_applicationId_idx";
ALTER INDEX "VendorAppeal_assignedReviewerId_status_idx" RENAME TO "MerchantAppeal_assignedReviewerId_status_idx";
ALTER INDEX "VendorAppeal_escalatedByAdminId_status_idx" RENAME TO "MerchantAppeal_escalatedByAdminId_status_idx";
ALTER INDEX "VendorAppeal_status_idx" RENAME TO "MerchantAppeal_status_idx";
ALTER INDEX "VendorAppeal_vendorId_idx" RENAME TO "MerchantAppeal_merchantId_idx";
ALTER INDEX "VendorApplication_assignedReviewerId_status_idx" RENAME TO "MerchantApplication_assignedReviewerId_status_idx";
ALTER INDEX "VendorApplication_countryId_idx" RENAME TO "MerchantApplication_countryId_idx";
ALTER INDEX "VendorApplication_status_idx" RENAME TO "MerchantApplication_status_idx";
ALTER INDEX "VendorApplication_userId_key" RENAME TO "MerchantApplication_userId_key";
ALTER INDEX "VendorCommissionConfig_countryId_idx" RENAME TO "MerchantCommissionConfig_countryId_idx";
ALTER INDEX "VendorCommissionConfig_countryId_key" RENAME TO "MerchantCommissionConfig_countryId_key";
ALTER INDEX "VendorCommissionRateHistory_createdAt_idx" RENAME TO "MerchantCommissionRateHistory_createdAt_idx";
ALTER INDEX "VendorCommissionRateHistory_vendorId_idx" RENAME TO "MerchantCommissionRateHistory_merchantId_idx";
ALTER INDEX "VendorComplianceCase_assignedReviewerId_status_idx" RENAME TO "MerchantComplianceCase_assignedReviewerId_status_idx";
ALTER INDEX "VendorComplianceCase_documentTypeId_idx" RENAME TO "MerchantComplianceCase_documentTypeId_idx";
ALTER INDEX "VendorComplianceCase_escalatedByAdminId_status_idx" RENAME TO "MerchantComplianceCase_escalatedByAdminId_status_idx";
ALTER INDEX "VendorComplianceCase_status_idx" RENAME TO "MerchantComplianceCase_status_idx";
ALTER INDEX "VendorComplianceCase_vendorId_idx" RENAME TO "MerchantComplianceCase_merchantId_idx";
ALTER INDEX "VendorComplianceWaiver_documentTypeId_idx" RENAME TO "MerchantComplianceWaiver_documentTypeId_idx";
ALTER INDEX "VendorComplianceWaiver_expiresAt_idx" RENAME TO "MerchantComplianceWaiver_expiresAt_idx";
ALTER INDEX "VendorComplianceWaiver_vendorId_idx" RENAME TO "MerchantComplianceWaiver_merchantId_idx";
ALTER INDEX "VendorDocument_applicationId_idx" RENAME TO "MerchantDocument_applicationId_idx";
ALTER INDEX "VendorDocument_documentTypeId_idx" RENAME TO "MerchantDocument_documentTypeId_idx";
ALTER INDEX "VendorDocument_expiryDate_idx" RENAME TO "MerchantDocument_expiryDate_idx";
ALTER INDEX "VendorDocument_payoutAccountId_idx" RENAME TO "MerchantDocument_payoutAccountId_idx";
ALTER INDEX "VendorDocument_status_idx" RENAME TO "MerchantDocument_status_idx";
ALTER INDEX "VendorDocument_vendorId_idx" RENAME TO "MerchantDocument_merchantId_idx";
ALTER INDEX "VendorNotification_createdAt_idx" RENAME TO "MerchantNotification_createdAt_idx";
ALTER INDEX "VendorNotification_vendorId_idx" RENAME TO "MerchantNotification_merchantId_idx";
ALTER INDEX "VendorNotification_vendorId_isRead_idx" RENAME TO "MerchantNotification_merchantId_isRead_idx";
ALTER INDEX "VendorPayoutAccount_accountNumberHash_idx" RENAME TO "MerchantPayoutAccount_accountNumberHash_idx";
ALTER INDEX "VendorPayoutAccount_assignedReviewerId_idx" RENAME TO "MerchantPayoutAccount_assignedReviewerId_idx";
ALTER INDEX "VendorPayoutAccount_countryPaymentMethodId_idx" RENAME TO "MerchantPayoutAccount_countryPaymentMethodId_idx";
ALTER INDEX "VendorPayoutAccount_isActive_idx" RENAME TO "MerchantPayoutAccount_isActive_idx";
ALTER INDEX "VendorPayoutAccount_mobileNumberHash_idx" RENAME TO "MerchantPayoutAccount_mobileNumberHash_idx";
ALTER INDEX "VendorPayoutAccount_vendorId_idx" RENAME TO "MerchantPayoutAccount_merchantId_idx";
ALTER INDEX "VendorPayoutAccount_verificationStatus_idx" RENAME TO "MerchantPayoutAccount_verificationStatus_idx";
ALTER INDEX "VendorProfileCuisine_cuisineId_idx" RENAME TO "MerchantProfileCuisine_cuisineId_idx";
ALTER INDEX "VendorProfileDietaryTag_dietaryTagId_idx" RENAME TO "MerchantProfileDietaryTag_dietaryTagId_idx";
ALTER INDEX "VendorProfile_averageRating_idx" RENAME TO "MerchantProfile_averageRating_idx";
ALTER INDEX "VendorProfile_createdAt_idx" RENAME TO "MerchantProfile_createdAt_idx";
ALTER INDEX "VendorProfile_displayName_idx" RENAME TO "MerchantProfile_displayName_idx";
ALTER INDEX "VendorProfile_isFeatured_idx" RENAME TO "MerchantProfile_isFeatured_idx";
ALTER INDEX "VendorProfile_isPublished_idx" RENAME TO "MerchantProfile_isPublished_idx";
ALTER INDEX "VendorProfile_primaryCuisineId_idx" RENAME TO "MerchantProfile_primaryCuisineId_idx";
ALTER INDEX "VendorProfile_reviewStatus_idx" RENAME TO "MerchantProfile_reviewStatus_idx";
ALTER INDEX "VendorProfile_totalReviews_idx" RENAME TO "MerchantProfile_totalReviews_idx";
ALTER INDEX "VendorProfile_vendorAccountId_idx" RENAME TO "MerchantProfile_merchantAccountId_idx";
ALTER INDEX "VendorProfile_vendorAccountId_key" RENAME TO "MerchantProfile_merchantAccountId_key";
ALTER INDEX "VendorTypeCountry_countryId_idx" RENAME TO "MerchantTypeCountry_countryId_idx";
ALTER INDEX "VendorTypeCountry_countryId_vendorTypeId_key" RENAME TO "MerchantTypeCountry_countryId_merchantTypeId_key";
ALTER INDEX "VendorTypeCountry_status_idx" RENAME TO "MerchantTypeCountry_status_idx";
ALTER INDEX "VendorTypeCountry_vendorTypeId_idx" RENAME TO "MerchantTypeCountry_merchantTypeId_idx";
ALTER INDEX "VendorType_name_key" RENAME TO "MerchantType_name_key";
ALTER INDEX "VendorType_slug_key" RENAME TO "MerchantType_slug_key";
ALTER INDEX "VendorType_status_idx" RENAME TO "MerchantType_status_idx";
ALTER INDEX "VendorUser_email_idx" RENAME TO "MerchantUser_email_idx";
ALTER INDEX "VendorUser_email_key" RENAME TO "MerchantUser_email_key";
ALTER INDEX "VendorUser_externalAuthId_idx" RENAME TO "MerchantUser_externalAuthId_idx";
ALTER INDEX "VendorUser_externalAuthId_key" RENAME TO "MerchantUser_externalAuthId_key";

-- 6. Tables
ALTER TABLE "DocumentTypeVendorType" RENAME TO "DocumentTypeMerchantType";
ALTER TABLE "VendorAccount" RENAME TO "MerchantAccount";
ALTER TABLE "VendorAppeal" RENAME TO "MerchantAppeal";
ALTER TABLE "VendorApplication" RENAME TO "MerchantApplication";
ALTER TABLE "VendorCommissionConfig" RENAME TO "MerchantCommissionConfig";
ALTER TABLE "VendorCommissionRateHistory" RENAME TO "MerchantCommissionRateHistory";
ALTER TABLE "VendorComplianceCase" RENAME TO "MerchantComplianceCase";
ALTER TABLE "VendorComplianceWaiver" RENAME TO "MerchantComplianceWaiver";
ALTER TABLE "VendorDocument" RENAME TO "MerchantDocument";
ALTER TABLE "VendorNotification" RENAME TO "MerchantNotification";
ALTER TABLE "VendorPayoutAccount" RENAME TO "MerchantPayoutAccount";
ALTER TABLE "VendorProfile" RENAME TO "MerchantProfile";
ALTER TABLE "VendorProfileCuisine" RENAME TO "MerchantProfileCuisine";
ALTER TABLE "VendorProfileDietaryTag" RENAME TO "MerchantProfileDietaryTag";
ALTER TABLE "VendorType" RENAME TO "MerchantType";
ALTER TABLE "VendorTypeCountry" RENAME TO "MerchantTypeCountry";
ALTER TABLE "VendorUser" RENAME TO "MerchantUser";

-- 7. Data that carries the vocabulary as a value.
--    Same mapping as the code. Covers permission keys and modules (grants
--    reference permissionId, so they follow), role names, seeded reason text
--    and the audit verbs reasons map to, seeded payment-method copy, and
--    audit/notification history (verbs, entity names, JSON field names).
--    Deliberately NOT rewritten:
--      * MerchantDocument.storageKey — an R2 object path; the object keeps
--        its key, new uploads use the new prefix.
--      * OutletInspection.notes — free text an admin wrote.
CREATE FUNCTION pg_temp.to_merchant(t text) RETURNS text LANGUAGE sql IMMUTABLE AS
$$ SELECT replace(replace(replace(t, 'vendor', 'merchant'), 'Vendor', 'Merchant'), 'VENDOR', 'MERCHANT') $$;

UPDATE "AdminPermission"
   SET "key" = pg_temp.to_merchant("key"),
       "module" = pg_temp.to_merchant("module"),
       "description" = pg_temp.to_merchant("description")
 WHERE ("key" || "module" || coalesce("description", '')) ILIKE '%vendor%';

UPDATE "AdminRole"
   SET "name" = pg_temp.to_merchant("name"),
       "displayName" = pg_temp.to_merchant("displayName"),
       "description" = pg_temp.to_merchant("description")
 WHERE ("name" || "displayName" || coalesce("description", '')) ILIKE '%vendor%';

UPDATE "AdminActionReason"
   SET "label" = pg_temp.to_merchant("label"),
       "description" = pg_temp.to_merchant("description"),
       "appliesTo" = CASE WHEN "appliesTo" IS NULL THEN NULL
                          ELSE ARRAY(SELECT pg_temp.to_merchant(v) FROM unnest("appliesTo") WITH ORDINALITY AS u(v, i) ORDER BY i) END
 WHERE ("label" || coalesce("description", '') || coalesce(array_to_string("appliesTo", ','), '')) ILIKE '%vendor%';

UPDATE "PaymentMethod"
   SET "description" = pg_temp.to_merchant("description")
 WHERE "description" ILIKE '%vendor%';

UPDATE "AuditLog"
   SET "action" = pg_temp.to_merchant("action"),
       "entityType" = pg_temp.to_merchant("entityType"),
       "changes" = pg_temp.to_merchant("changes"::text)::jsonb,
       "metadata" = pg_temp.to_merchant("metadata"::text)::jsonb
 WHERE ("action" || "entityType" || coalesce("changes"::text, '') || coalesce("metadata"::text, '')) ILIKE '%vendor%';

UPDATE "AdminNotification"
   SET "metadata" = pg_temp.to_merchant("metadata"::text)::jsonb
 WHERE "metadata"::text ILIKE '%vendor%';

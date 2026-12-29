-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN');

-- CreateEnum
CREATE TYPE "EmploymentStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'TERMINATED');

-- CreateEnum
CREATE TYPE "SalaryModel" AS ENUM ('SPLIT_BASIC_OT', 'ALL_IN_DAILY');

-- CreateEnum
CREATE TYPE "RosterShiftCode" AS ENUM ('MORNING_7', 'NIGHT_19', 'OFF', 'ABSENT', 'NO_DUTY');

-- CreateEnum
CREATE TYPE "EtasBatchStatus" AS ENUM ('PREVIEW', 'CONFIRMED');

-- CreateEnum
CREATE TYPE "PayrollStatus" AS ENUM ('DRAFT', 'NEEDS_REVIEW', 'APPROVED', 'LOCKED');

-- CreateEnum
CREATE TYPE "ExpiryDocType" AS ENUM ('PASSPORT', 'QID', 'MOI');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'ADMIN',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_attempts" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "ip_address" TEXT NOT NULL,
    "succeeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "company_name" TEXT NOT NULL DEFAULT 'Refined Radiance',
    "currency" TEXT NOT NULL DEFAULT 'QAR',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Qatar',
    "default_divisor_days" INTEGER NOT NULL DEFAULT 30,
    "cap_total_days_at_divisor" BOOLEAN NOT NULL DEFAULT false,
    "round_final_to_whole_qar" BOOLEAN NOT NULL DEFAULT true,
    "default_shift_hours" DECIMAL(5,2) NOT NULL DEFAULT 12.00,
    "default_ot_hours_shift" DECIMAL(5,2) NOT NULL DEFAULT 4.00,
    "expiry_alert_days_before" INTEGER NOT NULL DEFAULT 30,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "company_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "salary_model" "SalaryModel" NOT NULL DEFAULT 'ALL_IN_DAILY',
    "default_monthly_package" DECIMAL(12,2) NOT NULL DEFAULT 1200.00,
    "default_basic_pool" DECIMAL(12,2),
    "default_daily_rate" DECIMAL(12,6),
    "default_ot_hourly_rate" DECIMAL(12,4),
    "shift_hours" DECIMAL(5,2) NOT NULL DEFAULT 12.00,
    "ot_hours_per_shift" DECIMAL(5,2) NOT NULL DEFAULT 4.00,
    "divisor_days" INTEGER NOT NULL DEFAULT 30,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" TEXT NOT NULL,
    "t_card_no" TEXT NOT NULL,
    "rrc_id_no" TEXT,
    "full_name" TEXT NOT NULL,
    "supplier_id" TEXT NOT NULL,
    "department" TEXT,
    "position" TEXT NOT NULL DEFAULT 'CLEANER',
    "date_of_birth" DATE,
    "camp_entry_date" DATE,
    "joining_date" DATE NOT NULL,
    "new_joining_date" DATE,
    "leaving_date" DATE,
    "gender" TEXT,
    "marital_status" TEXT,
    "nationality" TEXT,
    "passport_no" TEXT,
    "passport_validity" DATE,
    "qid_no" TEXT,
    "qid_validity" DATE,
    "moi_expiry_date" DATE,
    "mobile_no" TEXT,
    "has_insurance" BOOLEAN NOT NULL DEFAULT false,
    "employment_status" "EmploymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "remarks" TEXT,
    "override_salary_model" "SalaryModel",
    "override_monthly_package" DECIMAL(12,2),
    "override_basic_pool" DECIMAL(12,2),
    "override_daily_rate" DECIMAL(12,6),
    "override_ot_hourly_rate" DECIMAL(12,4),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roster_entries" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "roster_date" DATE NOT NULL,
    "shift_code" "RosterShiftCode" NOT NULL,
    "notes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_id" TEXT NOT NULL,
    "updated_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "roster_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roster_audit_logs" (
    "id" TEXT NOT NULL,
    "roster_entry_id" TEXT,
    "employee_id" TEXT NOT NULL,
    "roster_date" DATE NOT NULL,
    "old_shift_code" "RosterShiftCode",
    "new_shift_code" "RosterShiftCode" NOT NULL,
    "reason" TEXT,
    "changed_by_id" TEXT NOT NULL,
    "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roster_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etas_import_batches" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "supplier_id" TEXT,
    "file_name" TEXT NOT NULL,
    "uploaded_by_id" TEXT NOT NULL,
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "matched_count" INTEGER NOT NULL DEFAULT 0,
    "unmatched_count" INTEGER NOT NULL DEFAULT 0,
    "status" "EtasBatchStatus" NOT NULL DEFAULT 'CONFIRMED',
    "warnings_json" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "etas_import_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etas_daily_entries" (
    "id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "work_date" DATE NOT NULL,
    "raw_value" TEXT NOT NULL,
    "hours_worked" DECIMAL(5,2),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "etas_daily_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etas_monthly_summaries" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "employee_id" TEXT NOT NULL,
    "total_hours" DECIMAL(7,2) NOT NULL,
    "present_days" DECIMAL(7,4) NOT NULL,
    "roster_off_days" INTEGER NOT NULL DEFAULT 0,
    "confirmed_off_days" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "roster_absent_days" INTEGER NOT NULL DEFAULT 0,
    "roster_no_duty_days" INTEGER NOT NULL DEFAULT 0,
    "partial_shift_count" INTEGER NOT NULL DEFAULT 0,
    "etas_absent_count" INTEGER NOT NULL DEFAULT 0,
    "mismatch_flags" JSONB,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "etas_monthly_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_periods" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "status" "PayrollStatus" NOT NULL DEFAULT 'DRAFT',
    "settings_snapshot" JSONB,
    "validation_summary" JSONB,
    "created_by_id" TEXT NOT NULL,
    "approved_by_id" TEXT,
    "approved_at" TIMESTAMPTZ(3),
    "locked_by_id" TEXT,
    "locked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payroll_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_items" (
    "id" TEXT NOT NULL,
    "payroll_period_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "supplier_id" TEXT NOT NULL,
    "supplier_name_snapshot" TEXT NOT NULL,
    "salary_model_snapshot" "SalaryModel" NOT NULL,
    "t_card_snapshot" TEXT NOT NULL,
    "employee_name_snapshot" TEXT NOT NULL,
    "total_hours" DECIMAL(7,2) NOT NULL,
    "present_days" DECIMAL(7,4) NOT NULL,
    "off_days" DECIMAL(5,2) NOT NULL,
    "absent_days" INTEGER NOT NULL DEFAULT 0,
    "no_duty_days" INTEGER NOT NULL DEFAULT 0,
    "total_days" DECIMAL(7,4) NOT NULL,
    "divisor_days_snapshot" INTEGER NOT NULL,
    "monthly_package_snapshot" DECIMAL(12,2) NOT NULL,
    "basic_pool_snapshot" DECIMAL(12,2),
    "daily_rate_snapshot" DECIMAL(12,6) NOT NULL,
    "basic_salary" DECIMAL(12,2) NOT NULL,
    "ot_hours_snapshot" DECIMAL(7,2) NOT NULL DEFAULT 0,
    "ot_hourly_rate_snapshot" DECIMAL(12,4),
    "ot_salary" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "addition" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "deduction" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "refreshment" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_salary" DECIMAL(12,2) NOT NULL,
    "exact_final_salary" DECIMAL(12,2) NOT NULL,
    "final_salary_rounded" DECIMAL(12,2) NOT NULL,
    "calculation_breakdown" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payroll_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_notification_states" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "doc_type" "ExpiryDocType" NOT NULL,
    "expiry_date" DATE NOT NULL,
    "acknowledged_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledged_by_id" TEXT NOT NULL,

    CONSTRAINT "document_notification_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "before_data" JSONB,
    "after_data" JSONB,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "login_attempts_identifier_created_at_idx" ON "login_attempts"("identifier", "created_at");

-- CreateIndex
CREATE INDEX "login_attempts_ip_address_created_at_idx" ON "login_attempts"("ip_address", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_name_key" ON "suppliers"("name");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_code_key" ON "suppliers"("code");

-- CreateIndex
CREATE INDEX "suppliers_is_active_idx" ON "suppliers"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "employees_t_card_no_key" ON "employees"("t_card_no");

-- CreateIndex
CREATE UNIQUE INDEX "employees_rrc_id_no_key" ON "employees"("rrc_id_no");

-- CreateIndex
CREATE INDEX "employees_supplier_id_idx" ON "employees"("supplier_id");

-- CreateIndex
CREATE INDEX "employees_employment_status_idx" ON "employees"("employment_status");

-- CreateIndex
CREATE INDEX "employees_department_idx" ON "employees"("department");

-- CreateIndex
CREATE INDEX "employees_full_name_idx" ON "employees"("full_name");

-- CreateIndex
CREATE INDEX "employees_passport_validity_idx" ON "employees"("passport_validity");

-- CreateIndex
CREATE INDEX "employees_qid_validity_idx" ON "employees"("qid_validity");

-- CreateIndex
CREATE INDEX "employees_moi_expiry_date_idx" ON "employees"("moi_expiry_date");

-- CreateIndex
CREATE INDEX "roster_entries_roster_date_shift_code_idx" ON "roster_entries"("roster_date", "shift_code");

-- CreateIndex
CREATE INDEX "roster_entries_employee_id_roster_date_idx" ON "roster_entries"("employee_id", "roster_date");

-- CreateIndex
CREATE UNIQUE INDEX "roster_entries_employee_id_roster_date_key" ON "roster_entries"("employee_id", "roster_date");

-- CreateIndex
CREATE INDEX "roster_audit_logs_employee_id_roster_date_idx" ON "roster_audit_logs"("employee_id", "roster_date");

-- CreateIndex
CREATE INDEX "roster_audit_logs_changed_at_idx" ON "roster_audit_logs"("changed_at");

-- CreateIndex
CREATE INDEX "etas_import_batches_year_month_idx" ON "etas_import_batches"("year", "month");

-- CreateIndex
CREATE INDEX "etas_daily_entries_batch_id_idx" ON "etas_daily_entries"("batch_id");

-- CreateIndex
CREATE INDEX "etas_daily_entries_work_date_idx" ON "etas_daily_entries"("work_date");

-- CreateIndex
CREATE UNIQUE INDEX "etas_daily_entries_employee_id_work_date_key" ON "etas_daily_entries"("employee_id", "work_date");

-- CreateIndex
CREATE INDEX "etas_monthly_summaries_year_month_idx" ON "etas_monthly_summaries"("year", "month");

-- CreateIndex
CREATE UNIQUE INDEX "etas_monthly_summaries_year_month_employee_id_key" ON "etas_monthly_summaries"("year", "month", "employee_id");

-- CreateIndex
CREATE INDEX "payroll_periods_status_idx" ON "payroll_periods"("status");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_periods_year_month_key" ON "payroll_periods"("year", "month");

-- CreateIndex
CREATE INDEX "payroll_items_payroll_period_id_supplier_id_idx" ON "payroll_items"("payroll_period_id", "supplier_id");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_items_payroll_period_id_employee_id_key" ON "payroll_items"("payroll_period_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_notification_states_employee_id_doc_type_expiry_da_key" ON "document_notification_states"("employee_id", "doc_type", "expiry_date");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roster_entries" ADD CONSTRAINT "roster_entries_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roster_entries" ADD CONSTRAINT "roster_entries_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roster_entries" ADD CONSTRAINT "roster_entries_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roster_audit_logs" ADD CONSTRAINT "roster_audit_logs_roster_entry_id_fkey" FOREIGN KEY ("roster_entry_id") REFERENCES "roster_entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roster_audit_logs" ADD CONSTRAINT "roster_audit_logs_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roster_audit_logs" ADD CONSTRAINT "roster_audit_logs_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etas_import_batches" ADD CONSTRAINT "etas_import_batches_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etas_import_batches" ADD CONSTRAINT "etas_import_batches_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etas_daily_entries" ADD CONSTRAINT "etas_daily_entries_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "etas_import_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etas_daily_entries" ADD CONSTRAINT "etas_daily_entries_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etas_monthly_summaries" ADD CONSTRAINT "etas_monthly_summaries_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_locked_by_id_fkey" FOREIGN KEY ("locked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_payroll_period_id_fkey" FOREIGN KEY ("payroll_period_id") REFERENCES "payroll_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_notification_states" ADD CONSTRAINT "document_notification_states_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_notification_states" ADD CONSTRAINT "document_notification_states_acknowledged_by_id_fkey" FOREIGN KEY ("acknowledged_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

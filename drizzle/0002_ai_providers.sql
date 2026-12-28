ALTER TABLE "user_ai_settings" DROP CONSTRAINT "user_ai_settings_provider_check";--> statement-breakpoint
ALTER TABLE "user_ai_settings" ADD COLUMN "base_url" text;--> statement-breakpoint
ALTER TABLE "user_ai_settings" ADD CONSTRAINT "user_ai_settings_provider_check" CHECK ("user_ai_settings"."provider" is null or "user_ai_settings"."provider" in ('anthropic','openai','google','xai','local'));
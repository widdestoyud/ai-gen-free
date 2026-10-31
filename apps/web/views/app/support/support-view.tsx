"use client";

import {
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  Select,
  Stack,
  Text,
  Textarea,
} from "@mantine/core";
import { PageShell } from "@/components/page-shell";
import { ErrorAlert } from "@/components/error-alert";
import { AppIcon } from "@/components/app-icon";
import { useI18n } from "@/lib/i18n";
import { useSupport, type SupportCategory } from "@/hooks/use-support";
import classes from "./support.module.css";

export function SupportPageView() {
  const { t } = useI18n("support");
  const {
    category,
    setCategory,
    message,
    setMessage,
    pending,
    error,
    errorCode,
    transactionId,
    success,
    characterCount,
    trimmedLength,
    isValid,
    userEmail,
    isProfileLoading,
    submitSupport,
    reset,
  } = useSupport();

  const categoryOptions = [
    { value: "invoice", label: t("categories.invoice") },
    { value: "billing", label: t("categories.billing") },
    { value: "generate", label: t("categories.generate") },
    { value: "account", label: t("categories.account") },
    { value: "other", label: t("categories.other") },
  ];

  const currentPlaceholder = t(`placeholders.${category}`);
  const isTooShort = message.length > 0 && trimmedLength < 10;
  const isTooLong = characterCount > 2000;
  const isCharCountInvalid = isTooShort || isTooLong;

  return (
    <PageShell title={t("title")} size="md">
      <Stack gap="md">
        <Text c="dimmed" size="sm">
          {t("subtitle")}
        </Text>

        {/* Read-Only Account Identity Box */}
        <Paper withBorder p="md" radius="md" className={classes.accountBanner}>
          <Group justify="space-between" align="center">
            <div>
              <Text size="xs" fw={600} c="dimmed">
                {t("account_notice_label")}
              </Text>
              <Text size="sm" fw={700} c="blue.4">
                {isProfileLoading ? "..." : userEmail || "-"}
              </Text>
            </div>
            <Badge
              color="blue"
              variant="light"
              size="sm"
              leftSection={<AppIcon name="shield-check" size={12} />}
            >
              IDOR Protected
            </Badge>
          </Group>
          <Text size="xs" c="dimmed" mt={4}>
            {t("account_notice_hint")}
          </Text>
        </Paper>

        {/* Success Alert */}
        {success ? (
          <Alert
            color="teal"
            variant="light"
            title={t("success_title")}
            icon={<AppIcon name="check" size={18} />}
            withCloseButton
            onClose={reset}
          >
            <Stack gap="xs">
              <Text size="sm">{success || t("success_body")}</Text>
              {transactionId ? (
                <Group gap="xs">
                  <Text size="xs" c="dimmed">
                    {t("reference_id")}:
                  </Text>
                  <Badge
                    size="xs"
                    variant="outline"
                    color="teal"
                    className={classes.transactionBadge}
                  >
                    {transactionId}
                  </Badge>
                </Group>
              ) : null}
            </Stack>
          </Alert>
        ) : null}

        {/* Error Alert */}
        <ErrorAlert message={error} code={errorCode} transactionId={transactionId} />

        {/* Support Request Form */}
        <form onSubmit={submitSupport}>
          <Paper withBorder p="lg" radius="md" className={classes.formPaper}>
            <Stack gap="md">
              <Select
                label={t("category_label")}
                placeholder={t("category_placeholder")}
                value={category}
                onChange={(val) => setCategory((val as SupportCategory) || "invoice")}
                data={categoryOptions}
                allowDeselect={false}
                disabled={pending}
                required
              />

              <div>
                <Textarea
                  label={t("message_label")}
                  description={t("message_hint")}
                  placeholder={currentPlaceholder}
                  value={message}
                  onChange={(e) => setMessage(e.currentTarget.value)}
                  disabled={pending}
                  maxLength={2000}
                  minRows={6}
                  autosize
                  required
                />
                <Group justify="flex-end" mt={4}>
                  <Text
                    size="xs"
                    c={isCharCountInvalid ? "red" : "dimmed"}
                    className={`${classes.charCount} ${isCharCountInvalid ? classes.charCountInvalid : ""}`}
                  >
                    {t("char_count", { count: characterCount })}
                  </Text>
                </Group>
              </div>

              <Group justify="flex-end">
                <Button
                  type="submit"
                  loading={pending}
                  disabled={!isValid || pending}
                  variant="gradient"
                  gradient={{ from: "#3b82f6", to: "#8b5cf6", deg: 135 }}
                  size="md"
                >
                  {pending ? t("submitting_btn") : t("submit_btn")}
                </Button>
              </Group>
            </Stack>
          </Paper>
        </form>
      </Stack>
    </PageShell>
  );
}

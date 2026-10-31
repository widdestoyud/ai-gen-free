"use client";

import {
  AppShell,
  Burger,
  Divider,
  Group,
  Menu,
  NavLink,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { LogoutConfirmModal } from "./logout-confirm-modal";
import { useLogoutConfirm } from "@/hooks/use-logout-confirm";
import { useWallet } from "@/hooks/use-wallet";
import { requestJson } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { AppIcon } from "@/components/app-icon";
import classes from "./app-workspace.module.css";

export function AppWorkspace({ children }: { children: ReactNode }) {
  const { t, locale, setLocale } = useI18n("nav");
  const pathname = usePathname();
  const [opened, { toggle, close }] = useDisclosure();
  const [langExpanded, setLangExpanded] = useState(false);
  const logout = useLogoutConfirm();
  const queryClient = useQueryClient();
  const wallet = useWallet();

  const { data: profileData } = useQuery<{
    user?: { email?: string; displayName?: string; avatarUrl?: string };
  }>({
    queryKey: queryKeys.customerProfile(),
    queryFn: async () => {
      const res = await requestJson<{
        user?: { email?: string; displayName?: string; avatarUrl?: string };
      }>("/api/customer-profile");
      return res.ok && res.data ? res.data : {};
    },
    staleTime: 30000,
  });

  const user = profileData?.user;
  const userName = user?.displayName?.trim() || user?.email || "Pengguna";
  const userInitial = (user?.displayName?.trim()?.[0] || user?.email?.[0] || "P").toUpperCase();

  const navItems = [
    { href: "/app/generate", label: t("generate"), icon: "sparkles" as const },
    { href: "/app/library", label: t("library"), icon: "image" as const },
    { href: "/app/billing", label: t("billing"), icon: "credit-card" as const },
  ];

  // Close mobile navbar on route changes
  useEffect(() => {
    close();
  }, [pathname, close]);

  // Global Realtime SSE listener for user invoice & balance events
  useEffect(() => {
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      try {
        eventSource = new EventSource("/api/invoices/events");

        eventSource.onmessage = (event) => {
          try {
            const parsed = JSON.parse(event.data);
            if (parsed?.type === "invoice_updated") {
              void queryClient.invalidateQueries({ queryKey: queryKeys.wallet() });
              void queryClient.invalidateQueries({ queryKey: queryKeys.billingLedger() });
              void queryClient.invalidateQueries({ queryKey: queryKeys.orderInvoices() });
              void queryClient.invalidateQueries({ queryKey: queryKeys.customerProfile() });
            }
          } catch {}
        };

        eventSource.onerror = () => {
          eventSource?.close();
          eventSource = null;
          reconnectTimer = setTimeout(connect, 5000);
        };
      } catch {}
    }

    connect();

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      eventSource?.close();
    };
  }, [queryClient]);

  return (
    <>
      <AppShell
        header={{ height: 56 }}
        navbar={{ width: 220, breakpoint: "sm", collapsed: { mobile: !opened } }}
        padding="md"
      >
        <AppShell.Header className={classes.header}>
          <Group h="100%" px="md" justify="space-between">
            <Group gap="sm">
              <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label="Toggle navigation" />
              <Group gap={8} align="center">
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#fff",
                  }}
                >
                  <AppIcon name="sparkles" size={16} />
                </div>
                <Title order={4} className={classes.brand}>
                  satulabs.id
                </Title>
              </Group>
            </Group>
          </Group>
        </AppShell.Header>

        <AppShell.Navbar className={classes.navbar} p="sm">
          <Stack justify="space-between" h="100%">
            <Stack gap={4}>
              {navItems.map((item) => (
                <NavLink
                  key={item.href}
                  component={Link}
                  href={item.href}
                  prefetch={item.href !== "/app/generate"}
                  label={item.label}
                  leftSection={<AppIcon name={item.icon} size={18} />}
                  active={pathname === item.href}
                  className={classes.nav}
                  onClick={() => close()}
                />
              ))}
            </Stack>

            {/* Bottom Section: User Info Card & Ellipsis Menu */}
            <div className={classes.bottomSection}>
              <Divider my="xs" color="rgba(255, 255, 255, 0.08)" />

              <Menu
                position="top-start"
                offset={10}
                width={220}
                shadow="xl"
                withinPortal
                transitionProps={{ transition: "pop", duration: 150 }}
                onClose={() => setLangExpanded(false)}
              >
                <Menu.Target>
                  <UnstyledButton
                    className={classes.userCard}
                    aria-label="Menu akun pengguna"
                  >
                    <div className={classes.userAvatar}>
                      {userInitial}
                    </div>
                    <div className={classes.userInfo}>
                      <span className={classes.userName} title={userName}>
                        {userName}
                      </span>
                      <span className={classes.userSparks}>
                        {wallet.available.toLocaleString()} Sparks
                      </span>
                    </div>
                    <div className={classes.moreIcon}>
                      <AppIcon name="more-horizontal" size={18} />
                    </div>
                  </UnstyledButton>
                </Menu.Target>

                <Menu.Dropdown className={classes.menuDropdown}>
                  {/* 1. Profil */}
                  <Menu.Item
                    component={Link}
                    href="/app/profile"
                    prefetch={true}
                    leftSection={<AppIcon name="user" size={16} />}
                    className={classes.menuItem}
                    onClick={() => close()}
                  >
                    {t("profile")}
                  </Menu.Item>

                  {/* 2. Pesanan */}
                  <Menu.Item
                    component={Link}
                    href="/app/order"
                    prefetch={true}
                    leftSection={<AppIcon name="shopping-bag" size={16} />}
                    className={classes.menuItem}
                    onClick={() => close()}
                  >
                    {t("order")}
                  </Menu.Item>

                  {/* 3. Bahasa */}
                  <Menu.Item
                    leftSection={<AppIcon name="globe" size={16} />}
                    rightSection={
                      <Group gap={4} wrap="nowrap" align="center">
                        <Text size="xs" c="dimmed" fw={600}>
                          {locale === "id" ? "ID" : "EN"}
                        </Text>
                        <span
                          style={{
                            fontSize: "10px",
                            color: "#94a3b8",
                            transform: langExpanded ? "rotate(180deg)" : "rotate(0deg)",
                            transition: "transform 0.2s ease",
                            display: "inline-block",
                          }}
                        >
                          ▼
                        </span>
                      </Group>
                    }
                    className={classes.menuItem}
                    closeMenuOnClick={false}
                    onClick={(e) => {
                      e.stopPropagation();
                      setLangExpanded((prev) => !prev);
                    }}
                  >
                    {locale === "id" ? "Bahasa" : "Language"}
                  </Menu.Item>

                  {langExpanded ? (
                    <div style={{ paddingLeft: 8, paddingRight: 4, paddingTop: 2, paddingBottom: 2 }}>
                      <Menu.Item
                        leftSection={<span style={{ fontSize: "1.1rem" }}>🇮🇩</span>}
                        rightSection={locale === "id" ? <AppIcon name="check" size={14} /> : null}
                        onClick={() => {
                          setLocale("id");
                          setLangExpanded(false);
                        }}
                        fw={locale === "id" ? 700 : 400}
                        className={classes.menuItem}
                        style={{
                          color: locale === "id" ? "#38bdf8" : "inherit",
                          backgroundColor: locale === "id" ? "rgba(56, 189, 248, 0.12)" : "transparent",
                        }}
                      >
                        Indonesia
                      </Menu.Item>
                      <Menu.Item
                        leftSection={<span style={{ fontSize: "1.1rem" }}>🇬🇧</span>}
                        rightSection={locale === "en" ? <AppIcon name="check" size={14} /> : null}
                        onClick={() => {
                          setLocale("en");
                          setLangExpanded(false);
                        }}
                        fw={locale === "en" ? 700 : 400}
                        className={classes.menuItem}
                        style={{
                          color: locale === "en" ? "#38bdf8" : "inherit",
                          backgroundColor: locale === "en" ? "rgba(56, 189, 248, 0.12)" : "transparent",
                        }}
                      >
                        English
                      </Menu.Item>
                    </div>
                  ) : null}

                  {/* Bantuan & Pengaduan */}
                  <Menu.Item
                    component={Link}
                    href="/app/support"
                    prefetch={true}
                    leftSection={<AppIcon name="info" size={16} />}
                    className={classes.menuItem}
                    onClick={() => close()}
                  >
                    {t("support")}
                  </Menu.Item>

                  <Menu.Divider style={{ borderColor: "rgba(255, 255, 255, 0.1)" }} />

                  {/* 4. Keluar */}
                  <Menu.Item
                    color="red"
                    leftSection={<AppIcon name="log-out" size={16} />}
                    className={classes.menuItem}
                    style={{ color: "#f87171" }}
                    onClick={() => {
                      close();
                      logout.openConfirm();
                    }}
                  >
                    {t("logout")}
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            </div>
          </Stack>
        </AppShell.Navbar>

        <AppShell.Main>{children}</AppShell.Main>
      </AppShell>

      <LogoutConfirmModal
        opened={logout.opened}
        onClose={logout.closeConfirm}
        onConfirm={logout.confirmLogout}
        pending={logout.pending}
        error={logout.error}
      />
    </>
  );
}

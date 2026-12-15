"use client";

import { AppShell, Badge, Burger, Group, NavLink, Stack, Title } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { LogoutConfirmModal } from "./logout-confirm-modal";
import { LanguageSwitcher } from "./language-switcher";
import { useAdminLogoutConfirm } from "@/hooks/use-admin-logout-confirm";
import { useI18n } from "@/lib/i18n";
import { AppIcon, type IconName } from "@/components/app-icon";
import classes from "./app-workspace.module.css";

export function AdminWorkspace({ children }: { children: ReactNode }) {
  const t = useI18n("admin");
  const pathname = usePathname();
  const [opened, { toggle, close }] = useDisclosure();
  const logout = useAdminLogoutConfirm();

  const adminNav: Array<{
    href: string;
    label: string;
    icon: IconName;
    matchExact: boolean;
    external?: boolean;
  }> = [
    { href: "/admin", label: t("nav.curation"), icon: "inbox", matchExact: true },
    { href: "/admin/showcase", label: "Showcase", icon: "sparkles", matchExact: false },
    { href: "/admin/legal", label: "Legal CMS", icon: "shield-check", matchExact: false },
    { href: "/admin/models", label: t("nav.models"), icon: "cpu", matchExact: false },
    { href: "/admin/packages", label: t("nav.packages"), icon: "package", matchExact: false },
    { href: "/admin/templates", label: t("nav.templates"), icon: "image", matchExact: false },
    { href: "/admin/settings", label: t("nav.settings"), icon: "sliders-horizontal", matchExact: false },
    { href: "/admin/users", label: t("nav.users"), icon: "user", matchExact: false },
    { href: "/admin/jobs", label: t("nav.jobs"), icon: "activity", matchExact: false },
    { href: "http://localhost:5050", label: t("nav.telemetry"), icon: "external-link", matchExact: false, external: true },
    { href: "/admin/audit", label: t("nav.audit"), icon: "shield-check", matchExact: false },
  ];

  // Close mobile navbar on route changes
  useEffect(() => {
    close();
  }, [pathname, close]);

  const isNavActive = (href: string, matchExact?: boolean) => {
    if (matchExact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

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
              <Group gap="xs">
                <Title order={4} className={classes.brand}>
                  satulabs.id
                </Title>
                <Badge size="xs" variant="light" color="blue">
                  {t("badge")}
                </Badge>
              </Group>
            </Group>
            <Group gap="xs">
              <LanguageSwitcher />
            </Group>
          </Group>
        </AppShell.Header>

        <AppShell.Navbar className={classes.navbar} p="sm">
          <Stack justify="space-between" h="100%">
            <Stack gap={4}>
              {adminNav.map((item) => (
                <NavLink
                  key={item.href}
                  component={Link}
                  href={item.href}
                  target={item.external ? "_blank" : undefined}
                  rel={item.external ? "noreferrer" : undefined}
                  prefetch={false}
                  label={item.label}
                  leftSection={<AppIcon name={item.icon} size={18} />}
                  active={!item.external && isNavActive(item.href, item.matchExact)}
                  className={classes.nav}
                  onClick={() => close()}
                />
              ))}
            </Stack>
            <NavLink
              label={t("nav.logout")}
              leftSection={<AppIcon name="log-out" size={18} />}
              className={classes.logout}
              onClick={(event) => {
                event.preventDefault();
                close();
                logout.openConfirm();
              }}
            />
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

"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { type FocusEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Plus,
  Settings,
  User,
  X,
  Zap,
} from "lucide-react"
import { useSession, signOut } from "@/lib/auth-client"
import { APP_NAME } from "@repo/shared"
import {
  Avatar,
  BrandMark,
  FOCUS,
  NavDivider,
  NavPanel,
  NavRow,
  NavSectionLabel,
} from "./nav-primitives"
import { CREATE_ACTIONS, NAV_GROUPS, NAV_LINKS, isCurrent, type NavChild, type NavGroup } from "./nav-model"

/** Which panel is open. One at a time — they would otherwise overlap. */
type OpenPanel = NavGroup["id"] | "create" | "account" | null

/** App header. Draws from the `--color-*` tokens `AppShell` publishes. */
export default function Navbar() {
  const pathname = usePathname()
  const router = useRouter()
  const { data: session, refetch } = useSession()

  const [openPanel, setOpenPanel] = useState<OpenPanel>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  // `document` portals the mobile sheet out of the header, and does not exist
  // while server-rendering.
  const [mounted, setMounted] = useState(false)

  const headerRef = useRef<HTMLElement>(null)

  const user = session?.user
  const home = user ? "/dashboard" : "/"

  // `useSession` reads the cookie cache, which stores the user as they were when
  // the session was signed — an avatar added later (say, by a Google sign-in on
  // another device) is missing from it. Re-read the user from the database once
  // on mount, which also repairs the cache for later requests.
  const refreshedUser = useRef(false)
  useEffect(() => {
    if (refreshedUser.current) return
    refreshedUser.current = true
    refetch({ query: { disableCookieCache: true } })
  }, [refetch])

  useEffect(() => setMounted(true), [])

  // Close on an outside click. Bound to `mousedown` so the panel closes under
  // the same gesture that opened whatever was on top of it.
  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenPanel(null)
      }
    }

    document.addEventListener("mousedown", handlePointerDown)
    return () => document.removeEventListener("mousedown", handlePointerDown)
  }, [])

  // Every panel is tied to a route, so navigating away dismisses them all.
  // Otherwise the mobile sheet covers the page it just revealed.
  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger, not a read dependency
  useEffect(() => {
    setOpenPanel(null)
    setMobileOpen(false)
  }, [pathname])

  // Escape closes the topmost thing. The mobile sheet wins over a panel because
  // it is the one covering the page.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return
      if (mobileOpen) {
        setMobileOpen(false)
        return
      }
      const trigger = headerRef.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')
      if (trigger?.parentElement?.contains(document.activeElement)) trigger.focus()
      setOpenPanel(null)
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [mobileOpen])

  /* Scrolling behind the sheet keeps it from being dragged along by the page. */
  useEffect(() => {
    if (!mobileOpen) return

    const previous = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previous
    }
  }, [mobileOpen])

  function panelEvents(panel: NonNullable<OpenPanel>) {
    function close() {
      setOpenPanel((current) => current === panel ? null : current)
    }

    return {
      onPointerEnter(event: PointerEvent<HTMLDivElement>) {
        if (event.pointerType === "mouse") setOpenPanel(panel)
      },
      onPointerLeave(event: PointerEvent<HTMLDivElement>) {
        if (event.pointerType === "mouse") close()
      },
      onClick(event: React.MouseEvent<HTMLDivElement>) {
        if ((event.target as Element).closest("a")) close()
      },
      onBlur(event: FocusEvent<HTMLDivElement>) {
        if (!event.currentTarget.contains(event.relatedTarget)) close()
      },
    }
  }

  function activatePanel(panel: NonNullable<OpenPanel>, event: MouseEvent) {
    // Mouse hover already opened the panel. Keyboard and touch still toggle it.
    const mouse = "pointerType" in event && event.pointerType === "mouse"
    setOpenPanel((current) => current === panel && !mouse ? null : panel)
  }

  async function handleSignOut() {
    if (!window.dispatchEvent(new Event("before-sign-out", { cancelable: true }))) return
    setOpenPanel(null)
    setMobileOpen(false)
    await signOut()
    router.push("/auth")
  }

  if (pathname === "/onboarding") {
    return (
      <header className="border-b border-line bg-surface motion-safe:transition-colors">
        <div className="mx-auto flex h-14 max-w-400 items-center justify-between px-4 sm:px-6 lg:h-16 lg:px-8">
          <BrandMark name={APP_NAME} icon={<Zap size={16} />} />
          <button
            type="button"
            onClick={handleSignOut}
            className={`h-10 cursor-pointer rounded-lg px-2 text-sm font-medium text-ink-secondary hover:text-ink ${FOCUS}`}
          >
            Sign out
          </button>
        </div>
      </header>
    )
  }

  return (
    // The blur is doing the separating, so the surface only needs to be
    // near-opaque.
    <header
      ref={headerRef}
      className="sticky top-0 z-50 border-b border-line bg-surface/90 backdrop-blur-md"
    >
      <div className="mx-auto w-full max-w-400 px-4 sm:px-6 lg:px-8">
        <div className="flex h-14 items-center gap-3 lg:h-16 lg:gap-5">
          <Link
            href={home}
            className={`shrink-0 rounded-xl ${FOCUS}`}
            aria-label={`${APP_NAME} home`}
          >
            <BrandMark
              name={APP_NAME}
              icon={<Zap size={Math.round(34 * 0.46)} strokeWidth={2} />}
            />
          </Link>

          <nav className="hidden min-w-0 flex-1 items-center gap-1 lg:flex" aria-label="Primary">
            {NAV_LINKS.map((link) => {
              const current = isCurrent(pathname, [link.href])

              return (
                <Link
                  key={link.label}
                  href={link.href}
                  className={`flex h-10 items-center rounded-xl px-3.5 text-[14px] font-semibold transition ${FOCUS} ${
                    current
                      ? "bg-accent-soft text-accent-text"
                      : "text-ink-secondary hover:bg-surface-muted"
                  }`}
                  aria-current={current ? "page" : undefined}
                >
                  {link.label}
                </Link>
              )
            })}

            {NAV_GROUPS.map((group) => {
              const current = isCurrent(pathname, group.matches)
              const Icon = group.icon

              return (
                <div key={group.id} {...panelEvents(group.id)} className="relative">
                  <button
                    type="button"
                    onClick={(event) => activatePanel(group.id, event.nativeEvent)}
                    aria-expanded={openPanel === group.id}
                    aria-haspopup="true"
                    className={`flex h-10 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-[14px] font-semibold transition ${FOCUS} ${
                      current || openPanel === group.id
                        ? "bg-accent-soft text-accent-text"
                        : "text-ink-secondary hover:bg-surface-muted"
                    }`}
                  >
                    <Icon size={17} strokeWidth={2} aria-hidden />
                    {group.label}
                    <ChevronDown
                      size={14}
                      strokeWidth={2.4}
                      aria-hidden
                      className={`text-ink-muted motion-safe:transition-transform duration-200 ${
                        openPanel === group.id ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  <Dropdown open={openPanel === group.id} className="left-0 w-72">
                    {group.children.map((child) => (
                      <NavRow key={child.label} {...toRowProps(child)} />
                    ))}
                  </Dropdown>
                </div>
              )
            })}
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Notifications"
              className={`relative hidden size-10 cursor-pointer items-center justify-center rounded-xl text-ink-secondary transition sm:flex ${FOCUS} hover:bg-surface-muted`}
            >
              <Bell size={19} strokeWidth={2} aria-hidden />
              <span className="absolute top-2.5 right-2.5 size-2 rounded-full bg-accent ring-2 ring-surface" />
            </button>

            {user ? (
              <>
                {/* The one saturated surface in the header. */}
                <div {...panelEvents("create")} className="relative hidden lg:block">
                  <button
                    type="button"
                    onClick={(event) => activatePanel("create", event.nativeEvent)}
                    aria-expanded={openPanel === "create"}
                    aria-haspopup="true"
                    aria-label="Log activity"
                    className={`flex size-10 cursor-pointer items-center justify-center rounded-2xl bg-accent text-on-accent transition hover:bg-accent-hover active:opacity-80 ${FOCUS}`}
                  >
                    <Plus size={22} strokeWidth={2.4} aria-hidden />
                  </button>

                  <Dropdown open={openPanel === "create"} className="right-0 w-72">
                    {CREATE_ACTIONS.map((action) => (
                      <NavRow key={action.label} {...toRowProps(action)} />
                    ))}
                  </Dropdown>
                </div>

                <div {...panelEvents("account")} className="relative hidden lg:block">
                  <button
                    type="button"
                    onClick={(event) => activatePanel("account", event.nativeEvent)}
                    aria-expanded={openPanel === "account"}
                    aria-haspopup="true"
                    aria-label="Account menu"
                    className={`flex cursor-pointer items-center gap-1.5 rounded-full p-1 transition ${FOCUS} hover:bg-surface-muted`}
                  >
                    <Avatar src={user.image} name={user.name} />
                    <ChevronDown size={14} strokeWidth={2.4} className="text-ink-muted" aria-hidden />
                  </button>

                  <Dropdown open={openPanel === "account"} className="right-0 w-64">
                    <div className="px-4 py-4">
                      <p className="truncate text-[14px] font-bold text-ink">
                        {user.name || "Athlete"}
                      </p>
                      <p className="mt-0.5 truncate text-[12px] text-ink-muted">{user.email}</p>
                    </div>

                    <NavDivider />

                    <NavRow
                      href="/dashboard"
                      icon={<User size={17} strokeWidth={2} aria-hidden />}
                      label="My profile"
                      chevron
                    />
                    <NavRow
                      href="/settings"
                      icon={<Settings size={17} strokeWidth={2} aria-hidden />}
                      label="Settings & preferences"
                      chevron
                    />

                    <NavDivider />

                    <NavRow
                      onClick={handleSignOut}
                      icon={<LogOut size={17} strokeWidth={2} aria-hidden />}
                      label="Sign out"
                      tone="danger"
                    />
                  </Dropdown>
                </div>
              </>
            ) : (
              <Link
                href="/auth"
                className={`hidden h-10 items-center rounded-xl bg-accent px-4 text-[14px] font-semibold text-on-accent transition ${FOCUS} lg:flex`}
              >
                Sign in
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((current) => !current)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              className={`flex size-10 cursor-pointer items-center justify-center rounded-xl text-ink-secondary transition lg:hidden ${FOCUS} hover:bg-surface-muted`}
            >
              {mobileOpen ? (
                <X size={21} strokeWidth={2} aria-hidden />
              ) : (
                <Menu size={21} strokeWidth={2} aria-hidden />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Portalled: a backdrop filter makes the header the containing block for
          `position: fixed` descendants, so a sheet rendered in place would
          resolve `inset-0` against the header instead of the viewport.
          Gated on `mounted` because `document` does not exist during SSR. */}
      {mounted && mobileOpen
        ? createPortal(
            <MobileSheet
              home={home}
              user={user}
              onClose={() => setMobileOpen(false)}
              onSignOut={handleSignOut}
            />,
            document.body,
          )
        : null}
    </header>
  )
}

/** The full-height mobile menu. Sections are listed flat, not accordions. */
function MobileSheet({
  home,
  user,
  onClose,
  onSignOut,
}: {
  home: string
  /** `NonNullable<typeof user>` from the session, so this stays in step with it. */
  user: { name?: string | null; email?: string | null; image?: string | null } | null | undefined
  onClose: () => void
  onSignOut: () => void
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-surface lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
    >
      <div className="flex h-14 items-center justify-between px-4 sm:px-6">
        <Link
          href={home}
          onClick={onClose}
          className={`rounded-xl ${FOCUS}`}
          aria-label={`${APP_NAME} home`}
        >
          <BrandMark
            name={APP_NAME}
            icon={<Zap size={Math.round(34 * 0.46)} strokeWidth={2} />}
          />
        </Link>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close menu"
          className={`flex size-10 cursor-pointer items-center justify-center rounded-xl text-ink-secondary transition ${FOCUS}`}
        >
          <X size={21} strokeWidth={2} aria-hidden />
        </button>
      </div>

      <div className="h-[calc(100dvh-3.5rem)] overflow-y-auto overscroll-contain px-4 pt-2 pb-8 sm:px-6">
        <div className="mx-auto w-full max-w-lg">

          <section className="mt-6">
            <NavSectionLabel>Navigate</NavSectionLabel>
            <NavPanel>
              {NAV_LINKS.map((link) => (
                <NavRow key={link.label} href={link.href} label={link.label} chevron />
              ))}
            </NavPanel>
          </section>

          {NAV_GROUPS.map((group) => (
            <section key={group.id} className="mt-6">
              <NavSectionLabel>{group.label}</NavSectionLabel>
              <NavPanel>
                {group.children.map((child) => (
                  <NavRow key={child.label} {...toRowProps(child)} />
                ))}
              </NavPanel>
            </section>
          ))}

          <section className="mt-6">
            <NavSectionLabel>Create</NavSectionLabel>
            <NavPanel>
              {CREATE_ACTIONS.map((action) => (
                <NavRow key={action.label} {...toRowProps(action)} />
              ))}
            </NavPanel>
          </section>

          <div className="mt-6">
            {user ? (
              <NavPanel>
                <div className="flex items-center gap-3 px-4 py-4">
                  <Avatar src={user.image} name={user.name} size={40} />
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold text-ink">
                      {user.name || "Athlete"}
                    </p>
                    <p className="mt-0.5 truncate text-[12px] text-ink-muted">{user.email}</p>
                  </div>
                </div>

                <NavDivider />

                <NavRow
                  href="/dashboard"
                  icon={<User size={17} strokeWidth={2} aria-hidden />}
                  label="My profile"
                  chevron
                />
                <NavRow
                  href="/settings"
                  icon={<Settings size={17} strokeWidth={2} aria-hidden />}
                  label="Settings & preferences"
                  chevron
                />

                <NavDivider />

                <NavRow
                  onClick={onSignOut}
                  icon={<LogOut size={17} strokeWidth={2} aria-hidden />}
                  label="Sign out"
                  tone="danger"
                />
              </NavPanel>
            ) : (
              <Link
                href="/auth"
                className={`flex h-14 w-full items-center justify-center rounded-2xl bg-accent text-[15px] font-semibold text-on-accent transition active:opacity-80 ${FOCUS}`}
              >
                Sign in or create an account
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Maps a nav destination onto the row primitive's props. */
function toRowProps(child: NavChild) {
  const Icon = child.icon

  return {
    href: child.href,
    label: child.label,
    detail: child.detail,
    chevron: true,
    icon: <Icon size={17} strokeWidth={2} aria-hidden />,
  }
}

function Dropdown({ open, className, children }: {
  open: boolean
  className: string
  children: ReactNode
}) {
  // Hidden links still intersect the viewport and trigger Next.js prefetches.
  // Mount on first open, then keep the rows for the closing transition.
  const [visited, setVisited] = useState(false)
  if (open && !visited) setVisited(true)

  // Keep the gap inside the hover target as the pointer moves down to a row.
  return (
    <div
      inert={!open}
      className={`absolute top-full z-10 pt-2 motion-safe:transition-[opacity,translate] motion-safe:duration-150 ease-out ${className} ${
        open ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-1 opacity-0"
      }`}
    >
      {visited && <NavPanel>{children}</NavPanel>}
    </div>
  )
}

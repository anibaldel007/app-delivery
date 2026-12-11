import { Link, useLocation } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ArrowRight,
  LayoutDashboard,
  Utensils,
  Monitor,
  Bike,
  Database,
  RotateCcw,
  Play,
  Pause,
  Store,
  Radio,
  ChevronRight,
  Activity,
  ShoppingBag,
  CheckCheck,
  Wallet,
  PanelLeftClose,
  ExternalLink,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useDelivery } from "./store";
import { CustomerModule, PosModule, DriverModule, EventTimeline, ERPModule } from "./modules";
import { money } from "@/lib/delivery-model";
const nav = [
  { to: "/hub", name: "Vista general", icon: LayoutDashboard },
  { to: "/customer", name: "Menu / Cliente", icon: Utensils },
  { to: "/pos", name: "POS / Operación", icon: Monitor },
  { to: "/driver", name: "Driver / Entregas", icon: Bike },
  { to: "/erp", name: "Backoffice / ERP", icon: Database },
] as const;
export function Brand() {
  return (
    <Link to="/" className="brand">
      <span className="brand-icon">
        <ShoppingBag size={21} />
      </span>
      <span>
        Delivery<span className="brand-os">OS</span>
        <span className="brand-dot">.</span>
      </span>
    </Link>
  );
}
export function AppShell({
  children,
  title,
  subtitle,
}: {
  children: ReactNode;
  title: string;
  subtitle: string;
}) {
  const path = useLocation().pathname;
  const { state, reset, autoplay, setAutoplay, loaded, mode, connection, refreshing, retry } =
    useDelivery();
  const [collapsed, setCollapsed] = useState(false);
  const connectionLabel =
    connection === "online"
      ? "API en línea"
      : connection === "offline"
        ? "Sin conexión"
        : "Conectando…";
  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      <aside className="sidebar">
        <Brand />
        <div className="workspace">
          <div className="workspace-logo">{state.restaurant.initials}</div>
          <div>
            <strong>{state.restaurant.name}</strong>
            <span>
              {state.restaurant.branch}, {state.restaurant.city}
            </span>
          </div>
          <span className="workspace-chevron">⌄</span>
        </div>
        <span className="nav-label">WORKSPACE</span>
        <nav>
          {nav.map((n) => (
            <Button
              asChild
              variant="ghost"
              key={n.to}
              className={`nav-item ${path === n.to ? "active" : ""}`}
            >
              <Link to={n.to}>
                <n.icon size={19} />
                <span>{n.name}</span>
                {path === n.to && <span className="nav-active-dot" />}
              </Link>
            </Button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-card">
            <span>
              <Radio size={14} /> {mode === "api" ? "ENTORNO API" : "ENTORNO DEMO"}
            </span>
            <strong>Tu operación, conectada.</strong>
            <p>{state.restaurant.name} · Restaurante mexicano</p>
            <span className="demo-version">
              v1.0 <i /> {mode === "api" ? "MongoDB en vivo" : "Mock en vivo"}
            </span>
          </div>
          <div className="sidebar-profile">
            <div className="profile-avatar">AD</div>
            <div>
              <strong>Administrador</strong>
              <span>{state.restaurant.name} Workspace</span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              title="Contraer navegación"
              aria-label="Contraer navegación"
              onClick={() => setCollapsed(!collapsed)}
            >
              <PanelLeftClose />
            </Button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="app-topbar">
          <div className="breadcrumb">
            <Store size={15} />
            <span>{state.restaurant.name}</span>
            <ChevronRight size={13} />
            <strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            {mode === "api" ? (
              <>
                <span
                  className={`demo-pill connection-${connection}`}
                  aria-busy={connection === "connecting" || refreshing}
                >
                  <i /> {connectionLabel}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void retry()}
                  disabled={refreshing}
                  title="Volver a cargar los datos de la API"
                >
                  <RotateCcw />
                  Reintentar
                </Button>
              </>
            ) : (
              <>
                <span className="demo-pill">
                  <i /> {loaded ? "Demo en vivo" : "Restaurando demo…"}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={reset}
                  title="Restablecer datos iniciales"
                >
                  <RotateCcw />
                  Reset
                </Button>
                <Button
                  variant={autoplay ? "secondary" : "outline"}
                  size="sm"
                  onClick={() => setAutoplay(!autoplay)}
                >
                  {autoplay ? <Pause /> : <Play />}
                  {autoplay ? "Pausar flujo" : "Autoplay flujo"}
                </Button>
              </>
            )}
          </div>
        </header>
        <main className="app-main">
          <div className="page-heading">
            <div>
              <span className="eyebrow">LA MILPA WORKSPACE</span>
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
            <span className="branch-label">
              <MapPinIcon />
              {state.restaurant.branch} {mode === "mock" && <span className="mock-tag">DEMO</span>}
            </span>
          </div>
          {children}
        </main>
        <footer className="app-footer">
          <span>
            <i /> Todos los módulos conectados
          </span>
          <span>
            DeliveryOS <span> / </span> {state.restaurant.name}
          </span>
        </footer>
      </div>
    </div>
  );
}
function MapPinIcon() {
  return <Store size={14} />;
}
export function HubPage() {
  const { state, highlight, mode } = useDelivery();
  const [tab, setTab] = useState("customer");
  const [timeline, setTimeline] = useState(true);
  const activeDriver = state.drivers.find((driver) => driver.active);
  const stats = [
    {
      title: "Pedidos activos",
      value: state.orders.filter((o) => !["delivered", "cancelled"].includes(o.status)).length,
      icon: ShoppingBag,
      note: "En la operación",
      type: "primary",
    },
    {
      title: "En preparación",
      value: state.orders.filter((o) => ["confirmed", "preparing"].includes(o.status)).length,
      icon: Monitor,
      note: "En cocina",
      type: "amber",
    },
    {
      title: "En camino",
      value: state.orders.filter((o) => o.status === "out_for_delivery").length,
      icon: Bike,
      note: activeDriver ? `${activeDriver.name} · Repartidor activo` : "Sin repartidor activo",
      type: "blue",
    },
    {
      title: "Ventas del día",
      value: money(
        state.orders.filter((o) => o.posStatus === "paid").reduce((s, o) => s + o.total, 0),
      ),
      icon: Wallet,
      note: `${state.orders.filter((o) => o.status === "delivered").length} pedidos entregados`,
      type: "primary",
    },
  ];
  const modules = [
    {
      key: "customer",
      name: "Menu / Cliente",
      subtitle: "Del antojo al pedido",
      icon: Utensils,
      to: "/customer",
      component: <CustomerModule compact />,
    },
    {
      key: "pos",
      name: "POS / Operación",
      subtitle: "Tu cocina, en movimiento",
      icon: Monitor,
      to: "/pos",
      component: <PosModule compact />,
    },
    {
      key: "driver",
      name: "Driver / Entregas",
      subtitle: "La última milla, conectada",
      icon: Bike,
      to: "/driver",
      component: <DriverModule compact />,
    },
  ] as const;
  return (
    <AppShell
      title="Centro de operaciones"
      subtitle="Cada pedido, cada etapa. Toda tu operación en un solo lugar."
    >
      <div className="stats-grid">
        {stats.map((s) => (
          <div className="stat-item" key={s.title}>
            <div>
              <span>{s.title}</span>
              <strong>{s.value}</strong>
              <p>{s.note}</p>
            </div>
            <span className={`stat-icon stat-${s.type}`}>
              <s.icon size={20} />
            </span>
          </div>
        ))}
      </div>
      <div className="flow-strip">
        <span>
          <span className="live-dot" />
          Flujo conectado
        </span>
        {["Pedido creado", "Confirmado", "Preparando", "Listo", "En ruta", "Entregado"].map(
          (s, i) => (
            <span key={s} className="flow-step">
              {i > 0 && <ChevronRight size={13} />}
              <i />
              {s}
            </span>
          ),
        )}
        <span className="flow-end">
          <CheckCheck size={15} />
          Cerrado
        </span>
      </div>
      <div className="hub-section-heading">
        <h2>Operación en vivo {mode === "mock" && <span className="mock-tag">MOCK</span>}</h2>
        <Button variant="ghost" size="sm" onClick={() => setTimeline(!timeline)}>
          <Activity />
          {timeline ? "Ocultar actividad" : "Ver actividad"}
        </Button>
      </div>
      <div className="hub-mobile-tabs">
        {modules.map((m) => (
          <Button
            key={m.key}
            variant={tab === m.key ? "secondary" : "ghost"}
            onClick={() => setTab(m.key)}
          >
            <m.icon />
            {m.key === "customer" ? "Menu" : m.key === "pos" ? "POS" : "Driver"}
          </Button>
        ))}
      </div>
      <div className={`hub-layout ${timeline ? "" : "no-timeline"}`}>
        <div className="hub-panels">
          {modules.map((m, i) => (
            <section
              key={m.key}
              className={`module-panel module-${m.key} ${highlight === m.key ? "module-highlight" : ""} ${tab === m.key ? "mobile-selected" : ""}`}
            >
              <div className="panel-heading">
                <span className={`module-icon module-color-${m.key}`}>
                  <m.icon size={17} />
                </span>
                <div>
                  <h2>{m.name}</h2>
                  <p>{m.subtitle}</p>
                </div>
                <Button asChild variant="ghost" size="icon" title={`Abrir ${m.name}`}>
                  <Link to={m.to} aria-label={`Abrir ${m.name}`}>
                    <ArrowUpRight />
                  </Link>
                </Button>
                <span className="panel-index">0{i + 1}</span>
              </div>
              {m.component}
            </section>
          ))}
        </div>
        {timeline && (
          <aside className="activity-panel">
            <div className="activity-heading">
              <h3>
                <Activity size={15} />
                Actividad
              </h3>
              <span className="live-dot" />
            </div>
            <p className="activity-subtitle">Trazabilidad en tiempo real</p>
            <EventTimeline />
            <Link to="/erp" className="audit-link">
              Ver auditoría completa <ArrowRight size={13} />
            </Link>
          </aside>
        )}
      </div>
      <div className="integration-status">
        <div>
          <span className="integration-logo">G</span>
          <strong>Gateway</strong>
          <span className="mock-tag">MOCK</span>
        </div>
        <span className="integration-line" />
        <span>
          <i /> Sincronización activa
        </span>
        <span className="integration-line" />
        <div>
          <span className="odoo-logo">odoo</span>
          <span className="mock-tag">MOCK</span>
          <Link to="/erp" aria-label="Ver Odoo ERP">
            <ExternalLink size={14} />
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
export function CustomerPage() {
  return (
    <AppShell title="Menu / Cliente" subtitle="Sabores de México, directo a tu puerta.">
      <CustomerModule />
    </AppShell>
  );
}
export function PosPage() {
  return (
    <AppShell
      title="POS / Operación"
      subtitle="Del primer pedido a la última entrega. Todo bajo control."
    >
      <PosModule />
    </AppShell>
  );
}
export function DriverPage() {
  return (
    <AppShell title="Driver / Entregas" subtitle="Cada entrega cuenta. Tu ruta comienza aquí.">
      <DriverModule />
    </AppShell>
  );
}
export function ERPPage() {
  return (
    <AppShell
      title="Backoffice / ERP"
      subtitle="Pedidos, caja y trazabilidad. Una visión completa de tu negocio."
    >
      <ERPModule />
    </AppShell>
  );
}

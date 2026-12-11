import { useState } from "react";
import {
  Plus,
  Minus,
  ShoppingBag,
  ArrowRight,
  MapPin,
  Phone,
  Bike,
  Check,
  Clock,
  ChefHat,
  Package,
  CheckCheck,
  Search,
  UserRound,
  X,
  ReceiptText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDelivery } from "./store";
import {
  categories,
  labels,
  posLabels,
  money,
  cartTotal,
  formatTime,
  formatDateTime,
  type Order,
  type Status,
} from "@/lib/delivery-model";
import menuGrid from "@/assets/menu-grid.jpg";
export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className={`status-badge status-${status}`}>
      <i />
      {labels[status]}
    </span>
  );
}
export function ProductPhoto({ photo, name }: { photo: number; name: string }) {
  return (
    <div className={`product-photo photo-${photo}`}>
      <img src={menuGrid} alt={name} width={1536} height={1024} loading="lazy" />
    </div>
  );
}
export function CustomerModule({ compact = false }: { compact?: boolean }) {
  const { state, add, createOrder, creatingOrder } = useDelivery();
  const [category, setCategory] = useState("Todos");
  const [search, setSearch] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const filtered = state.products.filter(
    (p) =>
      (category === "Todos" || p.category === category) &&
      p.name.toLowerCase().includes(search.toLowerCase()),
  );
  const count = state.cart.reduce((n, i) => n + i.quantity, 0);
  const total = cartTotal(state.cart, state.products);
  return (
    <div className={compact ? "customer-module compact" : "customer-module"}>
      <div className="restaurant-banner">
        <div className="restaurant-monogram">{state.restaurant.initials}</div>
        <div>
          <h3>{state.restaurant.name}</h3>
          <p>Cocina mexicana · {state.restaurant.branch}</p>
        </div>
        <span className="open-label">
          <i /> Abierto
        </span>
      </div>
      <div className="menu-tools">
        <div className="search-field">
          <Search size={16} />
          <Input
            aria-label="Buscar en el menú"
            placeholder="¿Qué se te antoja?"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="category-tabs">
          {categories.map((c) => (
            <Button
              key={c}
              size="sm"
              variant={category === c ? "secondary" : "ghost"}
              onClick={() => setCategory(c)}
            >
              {c}
            </Button>
          ))}
        </div>
      </div>
      <div className="customer-content">
        <div className="menu-grid">
          {filtered.map((p) => (
            <article className="product-card" key={p.id}>
              <ProductPhoto photo={p.photo} name={p.name} />
              <div className="product-info">
                <h4>{p.name}</h4>
                <p>{p.description}</p>
                <div>
                  <strong>{money(p.price)}</strong>
                  <Button
                    variant="outline"
                    size={compact ? "icon" : "sm"}
                    aria-label={`Agregar ${p.name}`}
                    title={`Agregar ${p.name}`}
                    onClick={() => {
                      add(p.id);
                      setConfirmation("");
                    }}
                  >
                    <Plus />
                    {!compact && "Agregar"}
                  </Button>
                </div>
              </div>
            </article>
          ))}
          {!filtered.length && <p className="empty-state">No encontramos productos.</p>}
        </div>
        <aside className="cart">
          <div className="section-heading">
            <h3>
              <ShoppingBag size={17} />
              Tu pedido
            </h3>
            <span className="count">{count}</span>
          </div>
          {confirmation && (
            <div className="order-success">
              <CheckCheck size={20} />
              <strong>¡Pedido creado!</strong>
              <span>{confirmation} · Lo estamos recibiendo.</span>
            </div>
          )}
          {!state.cart.length && !confirmation && (
            <div className="empty-cart">
              <ShoppingBag size={28} />
              <p>Algo rico está por llegar</p>
              <span>Tu carrito está vacío</span>
            </div>
          )}
          {state.cart.map((item) => {
            const product = state.products.find((p) => p.id === item.productId);
            if (!product) return null;
            return (
              <div className="cart-item" key={item.productId}>
                <div>
                  <strong>{product.name}</strong>
                  <span>{money(product.price * item.quantity)}</span>
                </div>
                <div className="quantity">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Quitar ${product.name}`}
                    onClick={() => add(product.id, -1)}
                  >
                    <Minus />
                  </Button>
                  <span>{item.quantity}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Más ${product.name}`}
                    onClick={() => add(product.id)}
                  >
                    <Plus />
                  </Button>
                </div>
              </div>
            );
          })}
          <div className="cart-total">
            <span>Subtotal</span>
            <span>{money(total)}</span>
            <span>Entrega</span>
            <span>Gratis</span>
            <strong>Total</strong>
            <strong>{money(total)}</strong>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const data = new FormData(form);
              const id = await createOrder(
                String(data.get("customer")).trim(),
                String(data.get("phone")).trim(),
                String(data.get("address")).trim(),
              );
              if (id) {
                setConfirmation(id);
                form.reset();
              }
            }}
          >
            <label>
              <UserRound size={14} /> Datos de entrega
            </label>
            <Input
              name="customer"
              aria-label="Nombre del cliente"
              placeholder="Nombre completo"
              required
              pattern=".*\S.*"
            />
            <Input
              name="phone"
              aria-label="Teléfono del cliente"
              placeholder="Teléfono"
              type="tel"
              required
              pattern="[+0-9 ()-]{7,20}"
            />
            <Input
              name="address"
              aria-label="Dirección de entrega"
              placeholder="Dirección de entrega"
              required
              pattern=".*\S.*"
            />
            <Button
              type="submit"
              className="w-full"
              disabled={!count || creatingOrder}
              aria-busy={creatingOrder}
            >
              {creatingOrder ? "Creando…" : "Crear pedido"} <ArrowRight />
            </Button>
          </form>
        </aside>
      </div>
    </div>
  );
}
function OrderCard({ order, compact = false }: { order: Order; compact?: boolean }) {
  const { state, advance, close, pending } = useDelivery();
  const [selectedDriver, setSelectedDriver] = useState(order.driverId || "");
  const assignedDriver = state.drivers.find((driver) => driver.id === order.driverId);
  const busy = Boolean(pending[order.id]);
  return (
    <article className="order-card">
      <div className="order-top">
        <strong>#{order.id.replace("DOS-", "")}</strong>
        <StatusBadge status={order.status} />
      </div>
      <h4>{order.customer}</h4>
      <div className="order-meta">
        <MapPin size={12} />
        {order.branch}
        <span>·</span>
        {formatTime(order.createdAt)}
      </div>
      <div className="order-items">
        {order.items.map((i) => (
          <p key={i.productId}>
            <span>{i.quantity}×</span>{" "}
            {i.name ?? state.products.find((p) => p.id === i.productId)?.name}
          </p>
        ))}
      </div>
      <div className="order-footer">
        <span>{order.items.reduce((a, i) => a + i.quantity, 0)} productos</span>
        <strong>{money(order.total)}</strong>
      </div>
      {order.status === "created" && (
        <Button
          size="sm"
          className="w-full"
          disabled={busy}
          onClick={() => advance(order.id, "confirmed", { module: "pos", actor: "POS" })}
        >
          <Check />
          Confirmar
        </Button>
      )}
      {order.status === "confirmed" && (
        <Button
          size="sm"
          className="w-full"
          disabled={busy}
          onClick={() => advance(order.id, "preparing", { module: "pos", actor: "POS" })}
        >
          <ChefHat />
          Preparar
        </Button>
      )}
      {order.status === "preparing" && (
        <Button
          size="sm"
          className="w-full"
          disabled={busy}
          onClick={() => advance(order.id, "ready", { module: "pos", actor: "POS" })}
        >
          <Package />
          Marcar listo
        </Button>
      )}
      {order.status === "ready" && (
        <div className="assign-control">
          <select
            aria-label={`Repartidor ${order.id}`}
            value={selectedDriver}
            onChange={(e) => setSelectedDriver(e.target.value)}
          >
            <option value="">Seleccionar rider</option>
            {state.drivers
              .filter((driver) => driver.active)
              .map((driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.name}
                </option>
              ))}
          </select>
          <Button
            size="sm"
            className="w-full"
            disabled={!selectedDriver || busy}
            onClick={() =>
              advance(order.id, "out_for_delivery", {
                driverId: selectedDriver,
                module: "pos",
                actor: "POS",
              })
            }
          >
            <Bike />
            Asignar rider
          </Button>
        </div>
      )}
      {order.status === "out_for_delivery" && (
        <div className="rider-assigned">
          <Bike size={15} /> {assignedDriver?.name ?? "El repartidor"} está en camino
        </div>
      )}
      {order.status === "delivered" && order.posStatus === "draft" && (
        <Button size="sm" className="w-full" disabled={busy} onClick={() => close(order.id)}>
          <ReceiptText />
          Cerrar y cobrar
        </Button>
      )}
      {order.posStatus === "paid" && (
        <div className="rider-assigned">
          <CheckCheck size={15} />
          Cerrado · Pagado
        </div>
      )}
      {!compact && ["created", "confirmed"].includes(order.status) && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full text-muted-foreground"
          disabled={busy}
          onClick={() => advance(order.id, "cancelled", { module: "pos", actor: "POS" })}
        >
          <X />
          Cancelar
        </Button>
      )}
    </article>
  );
}
export function PosModule({ compact = false }: { compact?: boolean }) {
  const { state } = useDelivery();
  const groups: { name: string; statuses: Status[]; icon: typeof Clock; className: string }[] = [
    { name: "Nuevos", statuses: ["created", "confirmed"], icon: Clock, className: "new" },
    { name: "Preparando", statuses: ["preparing"], icon: ChefHat, className: "preparing" },
    { name: "Listos", statuses: ["ready", "out_for_delivery"], icon: Package, className: "ready" },
    {
      name: "Cerrados",
      statuses: ["delivered", "cancelled"],
      icon: CheckCheck,
      className: "closed",
    },
  ];
  return (
    <div className={compact ? "pos-board compact" : "pos-board"}>
      {groups.map((g) => {
        const orders = state.orders.filter((o) => g.statuses.includes(o.status));
        return (
          <section className={`kanban-column column-${g.className}`} key={g.name}>
            <div className="column-heading">
              <g.icon size={15} />
              <h3>{g.name === "Listos" && !compact ? "Listos para entregar" : g.name}</h3>
              <span className="count">{orders.length}</span>
            </div>
            <div className="column-orders">
              {orders.map((order) => (
                <OrderCard key={order.id} order={order} compact={compact} />
              ))}
              {!orders.length && <div className="empty-column">Sin pedidos</div>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
export function DriverModule({ compact = false }: { compact?: boolean }) {
  const { state, advance, pending } = useDelivery();
  const [filter, setFilter] = useState("En ruta");
  const [activeDriver, setActiveDriver] = useState(
    () => state.drivers.find((driver) => driver.active)?.id ?? "",
  );
  const active = state.drivers.find((driver) => driver.id === activeDriver) ?? state.drivers[0];
  const activeName = active?.name ?? "Repartidor";
  const groups: Record<string, Status[]> = {
    Pendientes: ["created", "confirmed", "preparing", "ready"],
    "En ruta": ["out_for_delivery"],
    Completados: ["delivered", "cancelled"],
  };
  const assigned = state.orders.filter((o) => o.driverId === activeDriver);
  const shown = assigned.filter((o) => (groups[filter] ?? []).includes(o.status));
  return (
    <div className={compact ? "driver-module compact" : "driver-module"}>
      <div className="driver-profile">
        <div className="driver-avatar">{activeName.charAt(0).toUpperCase()}</div>
        <div>
          <h3>
            {activeName} {active?.active && <span className="online-dot" />}
          </h3>
          <p>Repartidor · {state.restaurant.branch}</p>
        </div>
        <select
          aria-label="Driver activo"
          value={activeDriver}
          onChange={(e) => setActiveDriver(e.target.value)}
        >
          {state.drivers
            .filter((driver) => driver.active)
            .map((driver) => (
              <option value={driver.id} key={driver.id}>
                {driver.name}
              </option>
            ))}
        </select>
      </div>
      <div className="driver-summary">
        <div>
          <strong>{assigned.filter((o) => o.status === "out_for_delivery").length}</strong>
          <span>En ruta</span>
        </div>
        <div>
          <strong>{assigned.filter((o) => o.status === "delivered").length}</strong>
          <span>Entregados</span>
        </div>
        <div>
          <strong>
            {money(
              assigned.filter((o) => o.status === "delivered").reduce((sum, o) => sum + o.total, 0),
            )}
          </strong>
          <span>Entregado</span>
        </div>
      </div>
      <div className="driver-tabs">
        {Object.keys(groups).map((f) => (
          <Button
            key={f}
            variant={filter === f ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setFilter(f)}
          >
            {f}
            <span>{assigned.filter((o) => (groups[f] ?? []).includes(o.status)).length}</span>
          </Button>
        ))}
      </div>
      <div className="driver-orders">
        {shown.map((o) => (
          <article className="driver-order" key={o.id}>
            <div className="order-top">
              <strong>#{o.id.replace("DOS-", "")}</strong>
              <StatusBadge status={o.status} />
            </div>
            <h3>{o.customer}</h3>
            <div className="delivery-detail">
              <MapPin size={16} />
              <div>
                <strong>{o.address}</strong>
                <span>{state.restaurant.city}</span>
              </div>
            </div>
            <div className="delivery-detail">
              <Phone size={15} />
              <a href={`tel:${o.phone.replace(/\s/g, "")}`}>{o.phone}</a>
            </div>
            <div className="delivery-detail">
              <ShoppingBag size={15} />
              <span>
                {state.restaurant.name} · {o.branch}
              </span>
            </div>
            <div className="delivery-route">
              <i />
              <span>
                {state.restaurant.name}, {state.restaurant.branch}
              </span>
              <span className="route-dots" />
              <MapPin size={16} />
              <span>{o.address.split(",")[0]}</span>
            </div>
            <div className="order-footer">
              <span>Total del pedido</span>
              <strong>{money(o.total)}</strong>
            </div>
            {o.status === "out_for_delivery" && (
              <Button
                className="w-full"
                disabled={Boolean(pending[o.id])}
                onClick={() =>
                  advance(o.id, "delivered", {
                    driverId: activeDriver,
                    module: "driver",
                    actor: activeName,
                  })
                }
              >
                <CheckCheck />
                Marcar entregado
              </Button>
            )}
            {o.status === "ready" && (
              <Button
                className="w-full"
                disabled={Boolean(pending[o.id])}
                onClick={() =>
                  advance(o.id, "out_for_delivery", {
                    driverId: activeDriver,
                    module: "driver",
                    actor: activeName,
                  })
                }
              >
                <Bike />
                Marcar salida
              </Button>
            )}
            {["created", "confirmed"].includes(o.status) && (
              <Button
                variant="outline"
                className="w-full"
                disabled={Boolean(pending[o.id])}
                onClick={() => advance(o.id, "cancelled", { module: "driver", actor: activeName })}
              >
                Reportar incidencia
              </Button>
            )}
          </article>
        ))}
        {!shown.length && (
          <div className="empty-state">
            <Bike size={34} />
            <h4>Todo al día</h4>
            <p>No hay pedidos {filter.toLowerCase()}.</p>
          </div>
        )}
      </div>
      <div className="driver-note">
        <CheckCheck size={15} /> Conectado con operación
      </div>
    </div>
  );
}
export function EventTimeline({ full = false }: { full?: boolean }) {
  const { state } = useDelivery();
  const moduleLabel = (module: string) =>
    module === "customer"
      ? "Menu"
      : module === "driver"
        ? "Driver"
        : module === "system"
          ? "Sistema"
          : "POS";
  return (
    <div className={full ? "audit-list" : "timeline"}>
      {state.events.slice(0, full ? undefined : 9).map((e) => (
        <div className="timeline-event" key={e.id}>
          <div className={`event-dot event-${e.module}`} />
          <div>
            <strong>{e.label}</strong>
            <p>
              {e.orderId}{" "}
              <span>
                · {moduleLabel(e.module)}
                {full && (
                  <>
                    {" "}
                    · {e.actor}
                    {e.from && e.to ? ` · ${labels[e.from]} → ${labels[e.to]}` : ""}
                  </>
                )}
              </span>
            </p>
            {full && <code>{e.traceId}</code>}
          </div>
          <time>{formatTime(e.timestamp, full)}</time>
        </div>
      ))}
    </div>
  );
}
export function ERPModule() {
  const { state } = useDelivery();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("Pedidos");
  return (
    <>
      <div className="erp-toolbar">
        <div className="driver-tabs">
          {["Pedidos", "Auditoría"].map((t) => (
            <Button variant={tab === t ? "secondary" : "ghost"} onClick={() => setTab(t)} key={t}>
              {t}
            </Button>
          ))}
        </div>
        <Input
          aria-label="Buscar pedido"
          placeholder="Buscar por ID o cliente…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="erp-legend">
        <span>
          <i className="online-dot" />
          Estado operativo · delivery
        </span>
        <span>
          <ReceiptText size={14} />
          Estado POS · caja / contabilidad
        </span>
      </div>
      {tab === "Pedidos" ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {[
                  "order_id",
                  "restaurant_id",
                  "customer_name",
                  "total",
                  "status_operativo",
                  "status_pos",
                  "driver",
                  "updated_at",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {state.orders
                .filter((o) => `${o.id} ${o.customer}`.toLowerCase().includes(query.toLowerCase()))
                .map((o) => (
                  <tr key={o.id}>
                    <td>
                      <strong>{o.id}</strong>
                    </td>
                    <td>{o.restaurantId}</td>
                    <td>{o.customer}</td>
                    <td>{money(o.total)}</td>
                    <td>
                      <StatusBadge status={o.status} />
                      <code>{o.status}</code>
                    </td>
                    <td>
                      <span className={`accounting accounting-${o.posStatus}`}>
                        {posLabels[o.posStatus]}
                      </span>
                    </td>
                    <td>{state.drivers.find((d) => d.id === o.driverId)?.name || "—"}</td>
                    <td>{formatDateTime(o.updatedAt)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EventTimeline full />
      )}
      <div className="erp-footer">
        <span>
          {state.orders.length} pedidos · {state.restaurant.id}
        </span>
        <span>
          Odoo ERP <span className="mock-tag">MOCK</span>
        </span>
      </div>
    </>
  );
}

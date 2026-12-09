import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  Utensils,
  Monitor,
  Bike,
  Network,
  Database,
  Store,
  Fingerprint,
  UsersRound,
  TrendingDown,
  Check,
  ShoppingBag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { defaultRestaurant } from "@/lib/delivery-model";
import { Brand } from "./shell";
import hero from "@/assets/mexican-feast.jpg";
export function Landing() {
  const modules = [
    {
      icon: Utensils,
      name: "App Cliente",
      label: "MENU",
      detail: "Un antojo. Un pedido.",
      to: "/customer",
    },
    {
      icon: Monitor,
      name: "POS / Operación",
      label: "POS",
      detail: "Cocina y caja, en sintonía.",
      to: "/pos",
    },
    {
      icon: Bike,
      name: "Driver App",
      label: "DRIVER",
      detail: "Hasta la puerta del cliente.",
      to: "/driver",
    },
  ] as const;
  return (
    <div className="landing">
      <header className="landing-nav">
        <Brand />
        <nav>
          <Button asChild variant="ghost">
            <Link to="/customer">Menu</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/pos">POS</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/driver">Driver</Link>
          </Button>
        </nav>
        <Button asChild>
          <Link to="/hub">
            Abrir workspace <ArrowUpRight />
          </Link>
        </Button>
      </header>
      <main>
        <section className="landing-hero">
          <img
            src={hero}
            alt="Tacos de birria con guacamole, totopos y salsa mexicana"
            width={1536}
            height={1024}
          />
          <div className="hero-shade" />
          <div className="hero-copy">
            <span className="hero-eyebrow">
              <span className="live-dot" /> DEL PRIMER ANTOJO A LA ÚLTIMA MILLA
            </span>
            <h1>
              Sistema operativo
              <br />
              para restaurantes
              <br />
              con <em>delivery.</em>
            </h1>
            <p>
              Menu, POS y Driver. Tu restaurante conectado,
              <br className="desktop-break" /> del pedido a la puerta de tu cliente.
            </p>
            <div className="hero-actions">
              <Button asChild size="lg">
                <Link to="/hub">
                  Explorar DeliveryOS <ArrowRight />
                </Link>
              </Button>
              <span>
                <i /> DEMO INTERACTIVA
              </span>
            </div>
            <div className="hero-proof">
              <span>
                <Check size={14} />
                Un solo flujo
              </span>
              <span>
                <Check size={14} />
                Todos tus equipos
              </span>
              <span>
                <Check size={14} />
                Cero complicaciones
              </span>
            </div>
          </div>
          <div className="hero-order">
            <span className="hero-order-icon">
              <ShoppingBag size={20} />
            </span>
            <div>
              <strong>{defaultRestaurant.name} · Pedido #1044</strong>
              <p>
                <span className="live-dot" /> En camino a su próximo antojo
              </p>
            </div>
            <Bike size={24} />
          </div>
          <div className="hero-bottom">
            <span>HECHO PARA RESTAURANTES QUE NO SE DETIENEN</span>
            <span>01 — DELIVERYOS</span>
          </div>
        </section>
        <section className="architecture-section">
          <div className="section-title">
            <div>
              <span className="eyebrow">UN ECOSISTEMA. CERO FRICCIÓN.</span>
              <h2>
                Todo conectado.
                <br />
                Todo bajo control.
              </h2>
            </div>
            <p>
              Tres equipos, un mismo pedido.
              <br />
              Una operación que se mueve contigo.
            </p>
            <Button asChild variant="outline">
              <Link to="/hub">
                Ver operación en vivo <ArrowUpRight />
              </Link>
            </Button>
          </div>
          <div className="architecture-grid">
            {modules.map((m, i) => (
              <Link to={m.to} className="architecture-card" key={m.name}>
                <div>
                  <span className={`architecture-icon architecture-icon-${i}`}>
                    <m.icon size={24} />
                  </span>
                  <ArrowUpRight size={19} />
                </div>
                <span className="eyebrow">
                  0{i + 1} / {m.label}
                </span>
                <h3>{m.name}</h3>
                <p>{m.detail}</p>
                <span className="architecture-bottom">
                  Explorar módulo <ArrowRight size={16} />
                </span>
              </Link>
            ))}
          </div>
          <div className="architecture-connectors">
            <span />
            <span />
            <span />
          </div>
          <div className="gateway-band">
            <div>
              <Network size={22} />
              <strong>Gateway</strong>
              <span className="mock-tag">MOCK</span>
            </div>
            <span className="gateway-connection" />
            <div>
              <Database size={22} />
              <strong>Odoo ERP</strong>
              <span className="mock-tag">MOCK</span>
              <Button asChild variant="ghost" size="icon">
                <Link to="/erp" aria-label="Abrir ERP">
                  <ArrowUpRight />
                </Link>
              </Button>
            </div>
          </div>
        </section>
        <section className="benefits-section">
          <span className="eyebrow">MÁS OPERACIÓN. MENOS COMPLICACIONES.</span>
          <div className="benefits-grid">
            {[
              { icon: Store, title: "Multi-sucursal", text: "Cada sucursal, en el mismo lugar." },
              {
                icon: Fingerprint,
                title: "Trazabilidad total",
                text: "Cada paso del pedido tiene historia.",
              },
              {
                icon: UsersRound,
                title: "Un rol para cada equipo",
                text: "Cliente, cocina y repartidor en sintonía.",
              },
              {
                icon: TrendingDown,
                title: "Menor costo operativo",
                text: "Una operación simple, sin intermediarios.",
              },
            ].map((b) => (
              <div key={b.title}>
                <b.icon size={23} />
                <h3>{b.title}</h3>
                <p>{b.text}</p>
              </div>
            ))}
          </div>
        </section>
        <section className="landing-cta">
          <div>
            <span className="eyebrow">
              {defaultRestaurant.name.toUpperCase()} TE ESTÁ ESPERANDO
            </span>
            <h2>Tu siguiente pedido empieza aquí.</h2>
          </div>
          <Button asChild size="lg">
            <Link to="/hub">
              Entrar al workspace <ArrowRight />
            </Link>
          </Button>
        </section>
      </main>
      <footer className="landing-footer">
        <Brand />
        <span>Del pedido a la entrega. Sin perder el hilo.</span>
        <span>© 2026 DeliveryOS · Demo</span>
      </footer>
    </div>
  );
}

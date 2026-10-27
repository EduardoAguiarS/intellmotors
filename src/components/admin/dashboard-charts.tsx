"use client";
import {
  Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
// painel = azul da logo (ver globals.css); o laranja da logo entra como 4ª cor para separar bem as fatias
const PALETTE = ["#0F1115", "#0088C7", "#7FD3FB", "#FC7A00", "#14A05A", "#7C5CFF", "#D7DAE0"];
const tooltipStyle = { background: "#0F1115", border: "none", borderRadius: 10, color: "#fff", fontSize: 12 };

export function RevenueChart({ data }: { data: { label: string; revenue: number; orders: number }[] }) {
  return (
    <div className="h-[260px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
          <defs>
            <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0088C7" />
              <stop offset="100%" stopColor="#7FD3FB" />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#F1F2F5" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#737A89" }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
          <YAxis yAxisId="r" tick={{ fontSize: 11, fill: "#737A89" }} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 100000 ? `${Math.round(v / 100000)}k` : `${Math.round(v / 100)}`)} />
          <YAxis yAxisId="o" orientation="right" allowDecimals={false} tick={{ fontSize: 11, fill: "#737A89" }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelStyle={{ color: "#9aa0ad" }}
            formatter={(value, name) => (name === "Receita" ? [brl(Number(value)), name] : [value, name])}
          />
          <Bar yAxisId="r" dataKey="revenue" name="Receita" fill="url(#rev)" radius={[6, 6, 0, 0]} maxBarSize={28} />
          <Line yAxisId="o" dataKey="orders" name="Pedidos" stroke="#0F1115" strokeWidth={2} dot={false} type="monotone" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Donut({ data, money = false }: { data: { name: string; value: number }[]; money?: boolean }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <p className="flex h-[220px] items-center justify-center text-sm text-muted">Sem vendas no período.</p>;
  return (
    <div className="h-[220px]">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="90%"
            paddingAngle={data.filter((d) => d.value > 0).length > 1 ? 2 : 0}
            stroke="none"
          >
            {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
          </Pie>
          <Tooltip
            contentStyle={tooltipStyle}
            itemStyle={{ color: "#fff" }}
            formatter={(v) => [money ? brl(Number(v)) : `${v} (${Math.round((Number(v) / total) * 100)}%)`]}
          />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} layout="vertical" align="right" verticalAlign="middle" />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

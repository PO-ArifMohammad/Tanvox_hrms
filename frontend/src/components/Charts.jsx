import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

/** Ledger palette — matches the CSS tokens in index.css. */
const COLORS = ['#1F4D3D', '#B8902E', '#5B6B6E', '#A6432B', '#3D7A5C', '#8A7A55'];
const axis = { fontSize: 11, fontFamily: 'IBM Plex Mono, monospace', fill: '#5B6B6E' };
const tooltipStyle = { contentStyle: { background: '#FCFAF4', border: '1px solid #D8D2C2', borderRadius: 3, fontSize: 12 }, cursor: { fill: 'rgba(31,77,61,0.06)' } };

export function BarSeries({ data, x, bars, height = 240, format = (v) => v, layout }) {
  const vertical = layout === 'vertical';
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout={layout} margin={{ top: 8, right: 8, left: vertical ? 10 : 0, bottom: 0 }}>
        <CartesianGrid stroke="#D8D2C2" strokeDasharray="2 4" vertical={!vertical} horizontal={!vertical || undefined} />
        {vertical ? (
          <>
            <XAxis type="number" tick={axis} tickFormatter={format} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey={x} tick={axis} width={110} axisLine={false} tickLine={false} />
          </>
        ) : (
          <>
            <XAxis dataKey={x} tick={axis} axisLine={{ stroke: '#B9AF96' }} tickLine={false} />
            <YAxis tick={axis} tickFormatter={format} axisLine={false} tickLine={false} width={58} />
          </>
        )}
        <Tooltip {...tooltipStyle} formatter={(v) => format(v)} />
        {bars.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {bars.map((b, i) => <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color ?? COLORS[i]} radius={vertical ? [0, 2, 2, 0] : [2, 2, 0, 0]} maxBarSize={38} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function AreaSeries({ data, x, areas, height = 240, format = (v) => v }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#D8D2C2" strokeDasharray="2 4" vertical={false} />
        <XAxis dataKey={x} tick={axis} axisLine={{ stroke: '#B9AF96' }} tickLine={false} />
        <YAxis tick={axis} tickFormatter={format} axisLine={false} tickLine={false} width={58} />
        <Tooltip {...tooltipStyle} formatter={(v) => format(v)} />
        {areas.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {areas.map((a, i) => (
          <Area key={a.key} type="monotone" dataKey={a.key} name={a.name} stroke={a.color ?? COLORS[i]} fill={a.color ?? COLORS[i]} fillOpacity={0.12} strokeWidth={2} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function LineSeries({ data, x, lines, height = 240, format = (v) => v }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="#D8D2C2" strokeDasharray="2 4" vertical={false} />
        <XAxis dataKey={x} tick={axis} axisLine={{ stroke: '#B9AF96' }} tickLine={false} />
        <YAxis tick={axis} tickFormatter={format} axisLine={false} tickLine={false} width={58} />
        <Tooltip {...tooltipStyle} formatter={(v) => format(v)} />
        {lines.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {lines.map((l, i) => <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.color ?? COLORS[i]} strokeWidth={2} dot={{ r: 3 }} />)}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, nameKey = 'name', valueKey = 'value', height = 220 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={data} dataKey={valueKey} nameKey={nameKey} innerRadius="55%" outerRadius="85%" paddingAngle={2} stroke="#FCFAF4">
          {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
        </Pie>
        <Tooltip {...tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

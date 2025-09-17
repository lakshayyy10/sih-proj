import React, { useEffect, useState } from "react";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  Tooltip, ResponsiveContainer, CartesianGrid, XAxis, YAxis
} from "recharts";
import { InfluxDB } from "@influxdata/influxdb-client";
import "./App.css";

// --- InfluxDB Config ---
const url = "https://us-east-1-1.aws.cloud2.influxdata.com";
const token = "9xswEuG5B6Dg-6ZefhmcdtCMje4N1ft8ybt4IFejh2SGrh3nBhx83mzorkxinpnnnw7_yOeTc3kX78ge6QOZUg==";
const org = "quantumplate";
const bucket = "sensors";

interface DashboardData {
  solar_generation_W: number;
  battery_soc_pct: number;
  current_load_W: number;
  system_efficiency_pct: number;
  priority_high_W: number;
  priority_med_W: number;
  priority_low_W: number;
}

// --- Circular Gauge Component ---
const Gauge: React.FC<{ value: number }> = ({ value }) => {
  const radius = 45;
  const stroke = 8;
  const circumference = 2 * Math.PI * radius;
  const progress = (value / 100) * circumference;

  return (
    <svg width="120" height="120" viewBox="0 0 120 120">
      <circle
        cx="60"
        cy="60"
        r={radius}
        stroke="#222"
        strokeWidth={stroke}
        fill="none"
      />
      <circle
        cx="60"
        cy="60"
        r={radius}
        stroke="#00ffcc"
        strokeWidth={stroke}
        fill="none"
        strokeDasharray={circumference}
        strokeDashoffset={circumference - progress}
        strokeLinecap="round"
        transform="rotate(-90 60 60)"
        style={{ transition: "stroke-dashoffset 0.5s ease" }}
      />
      <text
        x="60"
        y="65"
        textAnchor="middle"
        fontSize="18"
        fill="#fff"
        fontWeight="bold"
      >
        {value.toFixed(1)}%
      </text>
    </svg>
  );
};

const App: React.FC = () => {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [solarHistory, setSolarHistory] = useState<{ time: string; value: number }[]>([]);
  const [batteryHistory, setBatteryHistory] = useState<{ time: string; value: number }[]>([]);

  useEffect(() => {
    const queryApi = new InfluxDB({ url, token }).getQueryApi(org);

    const fetchData = async () => {
      // --- Latest values ---
      const latestQuery = `
        from(bucket: "${bucket}")
          |> range(start: -2m)
          |> filter(fn: (r) => r._measurement == "microgrid")
          |> last()
      `;

      const result: Record<string, number> = {};
      await queryApi.collectRows(latestQuery).then((rows: any[]) => {
        rows.forEach((row: any) => {
          result[row._field] = row._value;
        });
        setDashboard(result as DashboardData);
      });

      // --- Solar history ---
      const solarQuery = `
        from(bucket: "${bucket}")
          |> range(start: -1h)
          |> filter(fn: (r) => r._measurement == "microgrid" and r._field == "solar_generation_W")
      `;
      const solarData: { time: string; value: number }[] = [];
      await queryApi.collectRows(solarQuery).then((rows: any[]) => {
        rows.forEach((row: any) => {
          solarData.push({ time: new Date(row._time).toLocaleTimeString(), value: row._value });
        });
        setSolarHistory(solarData);
      });

      // --- Battery SOC history ---
      const batteryQuery = `
        from(bucket: "${bucket}")
          |> range(start: -1h)
          |> filter(fn: (r) => r._measurement == "microgrid" and r._field == "battery_soc_pct")
      `;
      const batteryData: { time: string; value: number }[] = [];
      await queryApi.collectRows(batteryQuery).then((rows: any[]) => {
        rows.forEach((row: any) => {
          batteryData.push({ time: new Date(row._time).toLocaleTimeString(), value: row._value });
        });
        setBatteryHistory(batteryData);
      });
    };

    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadDistribution = dashboard
    ? [
        { name: "High Priority", value: dashboard.priority_high_W, color: "#ff4d4d" },
        { name: "Medium Priority", value: dashboard.priority_med_W, color: "#ffaa33" },
        { name: "Low Priority", value: dashboard.priority_low_W, color: "#00ff66" },
      ]
    : [];

  return (
    <div className="app">
      {/* Header */}
      <h1 className="title">☀️ Solar Microgrid Monitor</h1>
      <p className="subtitle">Load Balancer & Energy Management</p>

      {/* Top Row */}
      <div className="top-row">
        <div className="card">
          <p className="label">SOLAR GENERATION</p>
          <h2 className="value cyan">{dashboard?.solar_generation_W?.toFixed(2) ?? "--"}</h2>
          <span className="unit">W</span>
        </div>

        <div className="card battery">
          <Gauge value={dashboard?.battery_soc_pct ?? 0} />
          <p className="label">BATTERY SOC</p>
        </div>

        <div className="card">
          <p className="label">CURRENT LOAD</p>
          <h2 className="value cyan">{dashboard?.current_load_W?.toFixed(2) ?? "--"}</h2>
          <span className="unit">W</span>
        </div>
      </div>

      {/* Main Grid */}
      <div className="main-grid">
        {/* Left */}
        <div>
          <h3 className="section green">GENERATION & STORAGE</h3>
          <div className="card chart">
            <p className="label">SOLAR OUTPUT (Last 1h)</p>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={solarHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#222" />
                <XAxis dataKey="time" stroke="#555" />
                <YAxis stroke="#555" />
                <Tooltip contentStyle={{ background: "#111", border: "none" }} />
                <Line type="monotone" dataKey="value" stroke="#00ffcc" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="card chart">
            <p className="label">BATTERY SOC HISTORY</p>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={batteryHistory}>
                <CartesianGrid strokeDasharray="3 3" stroke="#222" />
                <XAxis dataKey="time" stroke="#555" hide />
                <YAxis stroke="#555" />
                <Tooltip contentStyle={{ background: "#111", border: "none" }} />
                <Bar dataKey="value" fill="#00ccff" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Middle */}
        <div>
          <h3 className="section cyan">DISTRIBUTION & EFFICIENCY</h3>
          <div className="card chart">
            <p className="label">LOAD DISTRIBUTION</p>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={loadDistribution} dataKey="value" outerRadius={90} label>
                  {loadDistribution.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: "#111", border: "none" }} />
              </PieChart>
            </ResponsiveContainer>
            <ul className="legend">
              {loadDistribution.map((item, idx) => (
                <li key={idx} style={{ color: item.color }}>
                  {item.name}: {item.value.toFixed(2)}W
                </li>
              ))}
            </ul>
          </div>

          <div className="card efficiency">
            <p className="label">SYSTEM EFFICIENCY</p>
            <h2 className="value green">
              {dashboard ? `${dashboard.system_efficiency_pct.toFixed(1)}%` : "--"}
            </h2>
          </div>
        </div>

        {/* Right */}
        <div>
          <h3 className="section yellow">ALERTS & CONTROL</h3>
          <div className="card alerts">
            <p className="label">SYSTEM ALERTS</p>
            <ul>
              {dashboard && dashboard.battery_soc_pct < 20 && (
                <li className="alert yellow">⚠ Battery low ({dashboard.battery_soc_pct.toFixed(1)}%)</li>
              )}
              {dashboard && dashboard.solar_generation_W > 50 && (
                <li className="alert cyan">☑ Peak solar generation detected</li>
              )}
              {dashboard && dashboard.current_load_W > 100 && (
                <li className="alert red">❌ Overload protection active</li>
              )}
            </ul>
          </div>

          <div className="card">
            <p className="label">DEVICE CONTROLS</p>
            <button className="btn-red">Shutdown</button>
          </div>

          <div className="card">
            <p className="label">INFLUXDB STATUS</p>
            <p className="status green">✔ Connected</p>
            <p className="status cyan">Live feed</p>
          </div>
          {/* NEW CARBON FOOTPRINT CARD */}
<div className="card">
  <p className="label">CARBON FOOTPRINT</p>
  {dashboard ? (
    <h2 className="value yellow">
      {((dashboard.solar_generation_W / 1000) * 0.82).toFixed(2)} kg CO₂ saved/hr
    </h2>
  ) : (
    <h2 className="value">--</h2>
  )}
  <p className="unit">Based on avg grid factor</p>
</div>


          {/* NEW CONTROL BUTTONS */}
          <div className="card">
            <p className="label">EXTRA CONTROLS</p>
            <div className="control-buttons">
              <button className="btn-green">Fan</button>
              <button className="btn-cyan">LED 1</button>
              <button className="btn-yellow">LED 2</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;

import React from "react";

/* Inline SVG mock of each Figma frame (was string-built + innerHTML in the
   prototype — now real JSX so React owns the tree). */
function LoginPart() {
  return (
    <>
      <rect x="95" y="34" width="110" height="110" rx="8" fill="#fff" stroke="#D7DAEC" />
      <rect x="107" y="48" width="86" height="12" rx="3" fill="#D7DAEC" />
      <rect x="107" y="66" width="86" height="12" rx="3" fill="#D7DAEC" />
      <rect x="107" y="84" width="86" height="12" rx="3" fill="#EEEDFD" stroke="#6459E8" strokeDasharray="3 2" />
      <rect x="107" y="104" width="86" height="14" rx="7" fill="#6459E8" />
      <rect x="107" y="124" width="52" height="7" rx="3" fill="#EDEFF8" />
    </>
  );
}

function QueuePart() {
  return (
    <>
      <rect x="12" y="28" width="276" height="16" rx="4" fill="#fff" stroke="#D7DAEC" />
      <rect x="18" y="32" width="44" height="8" rx="4" fill="#EEEDFD" />
      <rect x="68" y="32" width="36" height="8" rx="4" fill="#E9F2FE" />
      <rect x="12" y="52" width="276" height="98" rx="6" fill="#fff" stroke="#D7DAEC" />
      <rect x="12" y="52" width="276" height="14" fill="#F6F7FC" />
      {[0, 1, 2, 3, 4].map((r) => (
        <rect
          key={r}
          x="20"
          y={74 + r * 15}
          width="260"
          height="7"
          rx="3.5"
          fill={r % 2 ? "#EDEFF8" : "#F6F7FC"}
        />
      ))}
    </>
  );
}

function DetailPart() {
  return (
    <>
      <rect x="12" y="28" width="170" height="122" rx="6" fill="#fff" stroke="#D7DAEC" />
      <rect x="22" y="40" width="90" height="9" rx="4" fill="#D7DAEC" />
      <rect x="22" y="56" width="150" height="7" rx="3" fill="#EDEFF8" />
      <rect x="22" y="68" width="130" height="7" rx="3" fill="#EDEFF8" />
      <rect x="22" y="84" width="150" height="30" rx="5" fill="#F6F7FC" stroke="#E5E7F2" />
      <rect x="192" y="28" width="96" height="58" rx="6" fill="#fff" stroke="#D7DAEC" />
      <rect x="202" y="40" width="76" height="24" rx="4" fill="#F6F7FC" />
      <rect x="192" y="94" width="46" height="18" rx="9" fill="#12A150" />
      <rect x="242" y="94" width="46" height="18" rx="9" fill="#fff" stroke="#E5484D" />
      <rect x="192" y="120" width="96" height="30" rx="5" fill="#F6F7FC" stroke="#E5E7F2" strokeDasharray="3 2" />
    </>
  );
}

function UploadPart() {
  return (
    <>
      <rect x="30" y="40" width="240" height="80" rx="8" fill="#fff" stroke="#6459E8" strokeDasharray="6 4" />
      <text x="150" y="76" fontFamily="Segoe UI,sans-serif" fontSize="11" fill="#6459E8" textAnchor="middle">
        Drop files (pdf/png, max 25MB)
      </text>
      <rect x="30" y="128" width="70" height="14" rx="4" fill="#EEEDFD" />
      <rect x="108" y="128" width="70" height="14" rx="4" fill="#EEEDFD" />
      <rect x="186" y="128" width="70" height="14" rx="4" fill="#6459E8" />
    </>
  );
}

function ExceptionsPart() {
  return (
    <>
      <rect x="12" y="28" width="276" height="16" rx="4" fill="#fff" stroke="#D7DAEC" />
      <rect x="18" y="32" width="60" height="8" rx="4" fill="#FFF4E2" />
      <rect x="12" y="52" width="276" height="98" rx="6" fill="#fff" stroke="#D7DAEC" />
      {[0, 1, 2, 3, 4].map((r) => (
        <g key={r}>
          <rect x="20" y={62 + r * 17} width="180" height="8" rx="4" fill="#EDEFF8" />
          <rect
            x="240"
            y={60 + r * 17}
            width="40"
            height="12"
            rx="6"
            fill={r === 1 ? "#E9F8EF" : "#F6F7FC"}
            stroke="#D7DAEC"
          />
        </g>
      ))}
    </>
  );
}

function DashboardPart() {
  return (
    <>
      {[0, 1, 2, 3].map((c) => (
        <g key={c}>
          <rect x={12 + c * 70} y="28" width="62" height="36" rx="6" fill="#fff" stroke="#D7DAEC" />
          <rect x={20 + c * 70} y="36" width="30" height="10" rx="4" fill="#EEEDFD" />
          <rect x={20 + c * 70} y="50" width="20" height="7" rx="3" fill="#D7DAEC" />
        </g>
      ))}
      <rect x="12" y="72" width="176" height="78" rx="6" fill="#fff" stroke="#D7DAEC" />
      {[0, 1, 2, 3, 4].map((c) => (
        <rect
          key={c}
          x={24 + c * 32}
          y={140 - ((c % 3) + 1) * 18}
          width="18"
          height={((c % 3) + 1) * 18}
          rx="3"
          fill="#6459E8"
          opacity={0.5 + c * 0.1}
        />
      ))}
      <rect x="196" y="72" width="92" height="78" rx="6" fill="#fff" stroke="#D7DAEC" />
      {[0, 1, 2].map((r) => (
        <rect key={r} x="204" y={84 + r * 20} width="76" height="9" rx="4" fill="#EDEFF8" />
      ))}
    </>
  );
}

const PARTS = {
  "scr-login": <LoginPart />,
  "scr-queue": <QueuePart />,
  "scr-detail": <DetailPart />,
  "scr-upload": <UploadPart />,
  "scr-exceptions": <ExceptionsPart />,
  "scr-dashboard": <DashboardPart />,
};

export function ScreenSvg({ id, w = 250 }) {
  const h = Math.round(w * 0.55);
  return (
    <svg viewBox="0 0 300 165" width={w} height={h} preserveAspectRatio="xMidYMid slice">
      <rect width="300" height="165" fill="#EDEFF8" />
      <rect x="0" y="0" width="300" height="20" fill="#141833" />
      <circle cx="10" cy="10" r="3.5" fill="#6459E8" />
      {PARTS[id] || null}
    </svg>
  );
}

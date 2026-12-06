import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Maximize2, Minus, Plus, RotateCcw } from 'lucide-react';
import { getBuildingLabel, INHA_CAMPUS_FACILITIES } from '../types/lostFound';

interface CampusNodeGeometry {
  id: string;
  cx: number;
  cy: number;
  shape:
    | { type: 'rect'; x: number; y: number; w: number; h: number; rx?: number; rotate?: number }
    | { type: 'polygon'; points: string }
    | { type: 'circle'; r: number };
  labelOffsetY?: number;
  kind?: 'building' | 'field' | 'gate';
}

/**
 * Coordinates faithfully mapped to the official Inha Technical College campus signboard layout:
 * 22(후문), 9(9호관) at top-left; 10/4/14/2/3 at top-center/east;
 * 7(도서관)/6/5/8 at west; 0(본관)/1 at center; 11(종합실습관)/12(생활관) at east;
 * 20(운동장), 21(정문) at south.
 */
const CAMPUS_NODE_GEOMETRIES: readonly CampusNodeGeometry[] = [
  {
    id: '후문',
    cx: 82,
    cy: 64,
    shape: { type: 'circle', r: 22 },
    kind: 'gate',
  },
  {
    id: '9호관',
    cx: 174,
    cy: 94,
    shape: { type: 'polygon', points: '132,68 208,52 222,94 182,126 138,108' },
  },
  {
    id: '10호관',
    cx: 360,
    cy: 108,
    shape: { type: 'rect', x: 325, y: 84, w: 70, h: 48, rx: 8, rotate: -18 },
  },
  {
    id: '4호관',
    cx: 454,
    cy: 118,
    shape: { type: 'polygon', points: '404,88 494,64 514,122 478,136 470,118 446,126 456,148 418,162' },
  },
  {
    id: '동아리관',
    cx: 562,
    cy: 66,
    shape: { type: 'rect', x: 526, y: 46, w: 72, h: 38, rx: 8, rotate: -14 },
  },
  {
    id: '2호관',
    cx: 562,
    cy: 194,
    shape: { type: 'rect', x: 526, y: 158, w: 72, h: 66, rx: 8, rotate: -26 },
  },
  {
    id: '3호관',
    cx: 472,
    cy: 232,
    shape: { type: 'rect', x: 444, y: 206, w: 56, h: 48, rx: 8, rotate: -22 },
  },
  {
    id: '6호관',
    cx: 294,
    cy: 222,
    shape: { type: 'rect', x: 252, y: 202, w: 84, h: 38, rx: 8, rotate: -28 },
  },
  {
    id: '7호관',
    cx: 214,
    cy: 254,
    shape: { type: 'rect', x: 168, y: 234, w: 92, h: 42, rx: 8, rotate: -28 },
  },
  {
    id: '8호관',
    cx: 138,
    cy: 368,
    shape: { type: 'polygon', points: '88,332 146,320 184,376 154,412 104,394' },
  },
  {
    id: '5호관',
    cx: 318,
    cy: 336,
    shape: { type: 'rect', x: 274, y: 314, w: 88, h: 44, rx: 8, rotate: -28 },
  },
  {
    id: '본관',
    cx: 382,
    cy: 412,
    shape: { type: 'rect', x: 330, y: 390, w: 104, h: 44, rx: 8, rotate: -28 },
  },
  {
    id: '1호관',
    cx: 554,
    cy: 300,
    shape: { type: 'rect', x: 492, y: 276, w: 124, h: 46, rx: 8, rotate: -26 },
  },
  {
    id: '11호관',
    cx: 704,
    cy: 326,
    shape: { type: 'polygon', points: '646,282 722,258 764,344 692,374' },
  },
  {
    id: '생활관',
    cx: 828,
    cy: 382,
    shape: { type: 'polygon', points: '784,306 836,306 868,382 866,456 820,456 818,386' },
  },
  {
    id: '운동장',
    cx: 468,
    cy: 494,
    shape: { type: 'polygon', points: '356,474 494,418 574,492 436,554' },
    kind: 'field',
  },
  {
    id: '정문',
    cx: 668,
    cy: 534,
    shape: { type: 'circle', r: 24 },
    kind: 'gate',
  },
] as const;

const FACILITY_META = new Map(INHA_CAMPUS_FACILITIES.map((f) => [f.id, f]));
const GEOMETRY_MAP = new Map(CAMPUS_NODE_GEOMETRIES.map((g) => [g.id, g]));

interface InhaCampusMapProps {
  selectedLocations: string[];
  buildingItemCounts: Record<string, number>;
  resetSignal: number;
  onToggleBuilding: (buildingId: string) => void;
}

export function InhaCampusMap({
  selectedLocations,
  buildingItemCounts,
  resetSignal,
  onToggleBuilding,
}: InhaCampusMapProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [resetSignal]);

  const clampPan = (x: number, y: number, targetZoom: number) => {
    if (targetZoom <= 1) return { x: 0, y: 0 };
    const maxOffset = (targetZoom - 1) * 260;
    return {
      x: Math.max(-maxOffset, Math.min(maxOffset, x)),
      y: Math.max(-maxOffset * 0.7, Math.min(maxOffset * 0.7, y)),
    };
  };

  const handleZoomChange = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(1, Math.min(2.4, Number((prev + delta).toFixed(2))));
      setPan((p) => clampPan(p.x, p.y, next));
      return next;
    });
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    if (Math.hypot(dx, dy) > 5) {
      dragStateRef.current.moved = true;
    }
    if (dragStateRef.current.moved) {
      setPan(clampPan(dragStateRef.current.originX + dx, dragStateRef.current.originY + dy, zoom));
    }
  };

  const handlePointerUp = () => {
    dragStateRef.current.active = false;
  };

  const handleBuildingClick = (buildingId: string) => {
    if (dragStateRef.current.moved) {
      dragStateRef.current.moved = false;
      return;
    }
    onToggleBuilding(buildingId);
  };

  const handleBuildingKeyDown = (e: KeyboardEvent<SVGGElement>, buildingId: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onToggleBuilding(buildingId);
    }
  };

  // Ordered points for selected route line
  const selectedNodes = selectedLocations
    .map((id) => GEOMETRY_MAP.get(id))
    .filter((node): node is CampusNodeGeometry => Boolean(node));

  const routePolylinePoints = selectedNodes.map((n) => `${n.cx},${n.cy}`).join(' ');

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-[#F8F8FC]">
      {/* Map Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-3.5 py-2.5">
        <div>
          <p className="text-xs font-bold text-slate-900">인하공업전문대학 캠퍼스 지도</p>
          <p className="text-[11px] text-slate-500">
            방문한 건물을 순서대로 클릭하면 동선이 연결됩니다
          </p>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => handleZoomChange(-0.35)}
            disabled={zoom <= 1}
            aria-label="지도 축소"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-white disabled:opacity-40"
          >
            <Minus size={14} />
          </button>
          <span className="min-w-[44px] text-center text-[11px] font-bold text-slate-700 tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => handleZoomChange(0.35)}
            disabled={zoom >= 2.4}
            aria-label="지도 확대"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 transition-colors hover:bg-white disabled:opacity-40"
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
            aria-label="지도 원래 크기로"
            className="flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-white hover:text-[#5B46F6] disabled:opacity-40"
          >
            <Maximize2 size={12} />
            <span className="hidden sm:inline">기본</span>
          </button>
        </div>
      </div>

      {/* Interactive SVG Map Viewport */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`relative w-full overflow-hidden select-none ${
          zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
        style={{ touchAction: zoom > 1 ? 'none' : 'pan-y' }}
      >
        <div
          className="w-full transition-transform duration-150 ease-out"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          <svg
            viewBox="0 0 920 590"
            role="img"
            aria-label="인하공업전문대학 캠퍼스 동선 선택 지도"
            className="block h-auto w-full"
          >
            <defs>
              <pattern id="campusGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path
                  d="M 32 0 L 0 0 0 32"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="0.6"
                  strokeOpacity="0.45"
                />
              </pattern>
              <filter id="nodeShadow" x="-15%" y="-15%" width="130%" height="130%">
                <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#1E293B" floodOpacity="0.12" />
              </filter>
            </defs>

            {/* Campus Canvas */}
            <rect width="920" height="590" fill="#F4F6FA" />
            <rect width="920" height="590" fill="url(#campusGrid)" />

            {/* Green Perimeter & Lawns matching official map */}
            <path
              d="M 24 220 L 24 565 L 410 565 L 445 530 L 310 420 L 185 450 L 95 310 Z"
              fill="#DCFCE7"
              opacity="0.7"
            />
            <path
              d="M 595 28 L 892 28 L 892 555 L 755 555 L 870 465 L 860 285 L 620 120 Z"
              fill="#DCFCE7"
              opacity="0.6"
            />
            {/* Secondary athletic lawn east of 11호관 */}
            <polygon
              points="664,426 756,392 802,462 712,504"
              fill="#BBF7D0"
              stroke="#86EFAC"
              strokeWidth="1.5"
            />
            <text
              x="732"
              y="452"
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="#15803D"
            >
              보조구장
            </text>

            {/* Campus Pond (left-lower area near 8호관) */}
            <path
              d="M 50 400 Q 92 385 110 424 Q 118 468 78 492 Q 44 484 42 435 Z"
              fill="#DBEAFE"
              stroke="#93C5FD"
              strokeWidth="1.5"
            />
            <text x="76" y="446" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#2563EB">
              연못
            </text>

            {/* Campus Roads & Walkways */}
            <g fill="none" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round">
              {/* Main South Avenue */}
              <path d="M 380 580 L 790 492" strokeWidth="26" />
              {/* Main Gate to Central Plaza */}
              <path d="M 668 534 L 598 442 L 420 356 L 235 458 L 135 552" strokeWidth="22" />
              {/* East Road between 1호관 and 11호관 */}
              <path d="M 598 442 L 664 260 L 580 120 L 420 42" strokeWidth="18" />
              {/* Central Spine toward 4호관 and 후문 */}
              <path d="M 420 356 L 392 260 L 368 175 L 222 142 L 82 64" strokeWidth="18" />
              {/* West Loop near 7호관/8호관 */}
              <path d="M 222 142 L 154 238 L 220 340 L 315 398" strokeWidth="14" />
            </g>
            <g
              fill="none"
              stroke="#CBD5E1"
              strokeWidth="1.2"
              strokeDasharray="6 6"
              strokeLinecap="round"
            >
              <path d="M 380 580 L 790 492" />
              <path d="M 668 534 L 598 442 L 420 356 L 235 458" />
              <path d="M 420 356 L 392 260 L 222 142 L 82 64" />
            </g>

            {/* Sports Courts (17 테니스장, 18 농구장, 19 풋살장) */}
            <g opacity="0.85">
              <rect
                x="496"
                y="540"
                width="34"
                height="22"
                rx="3"
                transform="rotate(-14 513 551)"
                fill="#A7F3D0"
                stroke="#34D399"
                strokeWidth="1"
              />
              <rect
                x="538"
                y="530"
                width="32"
                height="22"
                rx="3"
                transform="rotate(-14 554 541)"
                fill="#FDE68A"
                stroke="#F59E0B"
                strokeWidth="1"
              />
              <rect
                x="578"
                y="518"
                width="36"
                height="24"
                rx="3"
                transform="rotate(-14 596 530)"
                fill="#BFDBFE"
                stroke="#60A5FA"
                strokeWidth="1"
              />
              <text x="556" y="568" textAnchor="middle" fontSize="9" fontWeight="600" fill="#475569">
                17·18·19 테니스·농구·풋살장
              </text>
            </g>

            {/* Landmark 13: 항공기 실습장 */}
            <g opacity="0.9">
              <polygon
                points="226,144 282,118 308,152 252,178"
                fill="#E2E8F0"
                stroke="#94A3B8"
                strokeWidth="1.2"
              />
              <text x="268" y="152" textAnchor="middle" fontSize="9" fontWeight="700" fill="#475569">
                13. 항공기실습장
              </text>
            </g>

            {/* Landmark 16: 교육용 B-727 항공기 */}
            <g transform="translate(618, 384) rotate(-25)" opacity="0.9">
              <path
                d="M -18 0 L 16 0 M -4 -14 L 4 0 L -4 14 M -15 -6 L -12 0 L -15 6"
                stroke="#64748B"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
              />
              <text
                x="0"
                y="22"
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="700"
                fill="#475569"
                transform="rotate(25)"
              >
                16. B-727
              </text>
            </g>

            {/* Clickable Campus Facilities */}
            {CAMPUS_NODE_GEOMETRIES.map((node) => {
              const meta = FACILITY_META.get(node.id);
              if (!meta) return null;

              const orderIndex = selectedLocations.indexOf(node.id);
              const isSelected = orderIndex !== -1;
              const isHovered = hoveredId === node.id;
              const itemCount = buildingItemCounts[node.id] ?? 0;

              const isField = node.kind === 'field';
              const isGate = node.kind === 'gate';

              const fill = isSelected
                ? '#5B46F6'
                : isField
                  ? isHovered
                    ? '#D1FAE5'
                    : '#BBF7D0'
                  : isGate
                    ? isHovered
                      ? '#EDE9FE'
                      : '#FFFFFF'
                    : isHovered
                      ? '#F1EFFD'
                      : '#FFFFFF';

              const stroke = isSelected
                ? '#3B28CC'
                : isHovered
                  ? '#5B46F6'
                  : isField
                    ? '#34D399'
                    : isGate
                      ? '#5B46F6'
                      : '#94A3B8';

              const textColor = isSelected
                ? '#FFFFFF'
                : isField
                  ? '#065F46'
                  : isGate
                    ? '#4A35E0'
                    : '#1E293B';

              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`${meta.label}${isSelected ? ` (방문 순서 ${orderIndex + 1})` : ''}${
                    itemCount > 0 ? `, 게시글 ${itemCount}건` : ''
                  }`}
                  onClick={() => handleBuildingClick(node.id)}
                  onKeyDown={(e) => handleBuildingKeyDown(e, node.id)}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId((prev) => (prev === node.id ? null : prev))}
                  className="cursor-pointer outline-none focus-visible:opacity-90"
                  filter="url(#nodeShadow)"
                >
                  {node.shape.type === 'rect' && (
                    <rect
                      x={node.shape.x}
                      y={node.shape.y}
                      width={node.shape.w}
                      height={node.shape.h}
                      rx={node.shape.rx ?? 6}
                      transform={
                        node.shape.rotate
                          ? `rotate(${node.shape.rotate} ${node.cx} ${node.cy})`
                          : undefined
                      }
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected ? 2.5 : 1.6}
                    />
                  )}

                  {node.shape.type === 'polygon' && (
                    <polygon
                      points={node.shape.points}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected ? 2.5 : 1.6}
                      strokeLinejoin="round"
                    />
                  )}

                  {node.shape.type === 'circle' && (
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r={node.shape.r}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected ? 2.5 : 1.8}
                    />
                  )}

                  {/* Building Code + Short Label */}
                  <text
                    x={node.cx}
                    y={node.cy + (isSelected ? 10 : 3)}
                    textAnchor="middle"
                    fontSize={isGate ? 10 : 11}
                    fontWeight="700"
                    fill={textColor}
                    className="pointer-events-none"
                  >
                    {meta.code ? `${meta.code}. ${meta.shortLabel}` : meta.shortLabel}
                  </text>

                  {/* Selected Order & Checkmark Badge */}
                  {isSelected && (
                    <g transform={`translate(${node.cx}, ${node.cy - 12})`} className="pointer-events-none">
                      <rect
                        x="-18"
                        y="-10"
                        width="36"
                        height="20"
                        rx="10"
                        fill="#FFFFFF"
                        stroke="#4A35E0"
                        strokeWidth="1.5"
                      />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fontSize="10.5"
                        fontWeight="800"
                        fill="#5B46F6"
                        className="tabular-nums"
                      >
                        ✓ {orderIndex + 1}
                      </text>
                    </g>
                  )}

                  {/* Matching Post Count Badge */}
                  {itemCount > 0 && (
                    <g
                      transform={`translate(${node.cx + 26}, ${node.cy - (isSelected ? 20 : 16)})`}
                      className="pointer-events-none"
                    >
                      <rect
                        x="-15"
                        y="-9"
                        width={isSelected ? 34 : 26}
                        height="18"
                        rx="9"
                        fill={isSelected ? '#1E1B4B' : '#EEF2FF'}
                        stroke={isSelected ? '#FFFFFF' : '#5B46F6'}
                        strokeWidth="1.2"
                      />
                      <text
                        x={isSelected ? 2 : -2}
                        y="3"
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="800"
                        fill={isSelected ? '#FFFFFF' : '#5B46F6'}
                        className="tabular-nums"
                      >
                        {isSelected ? `${itemCount}건` : itemCount}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Visual Route Connection Path between selected buildings in visit order */}
            {selectedNodes.length >= 2 && (
              <g className="pointer-events-none">
                <polyline
                  points={routePolylinePoints}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.92"
                />
                <polyline
                  points={routePolylinePoints}
                  fill="none"
                  stroke="#5B46F6"
                  strokeWidth="3.2"
                  strokeDasharray="8 5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {selectedNodes.slice(0, -1).map((fromNode, idx) => {
                  const toNode = selectedNodes[idx + 1];
                  const midX = (fromNode.cx + toNode.cx) / 2;
                  const midY = (fromNode.cy + toNode.cy) / 2;
                  const angleDeg =
                    (Math.atan2(toNode.cy - fromNode.cy, toNode.cx - fromNode.cx) * 180) /
                    Math.PI;
                  return (
                    <g
                      key={`${fromNode.id}-${toNode.id}`}
                      transform={`translate(${midX}, ${midY}) rotate(${angleDeg})`}
                    >
                      <circle r="7.5" fill="#5B46F6" stroke="#FFFFFF" strokeWidth="1.5" />
                      <path
                        d="M -2.5 -3 L 3 0 L -2.5 3"
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  );
                })}
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* Selected Route Summary Footer */}
      <div className="border-t border-slate-200/80 bg-white px-3.5 py-2.5">
        {selectedLocations.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-slate-700">방문 동선:</span>
            {selectedLocations.map((id, idx) => {
              const count = buildingItemCounts[id] ?? 0;
              return (
                <span key={id} className="inline-flex items-center gap-1">
                  {idx > 0 && <span className="text-slate-400">→</span>}
                  <button
                    type="button"
                    onClick={() => onToggleBuilding(id)}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-[#F1EFFD] px-2 py-0.5 text-[11px] font-bold text-[#5B46F6] hover:bg-[#E7E3FC]"
                  >
                    <span className="tabular-nums">{idx + 1}.</span>
                    <span>{getBuildingLabel(id)}</span>
                    {count > 0 && (
                      <span className="text-[#4A35E0] tabular-nums">({count}건)</span>
                    )}
                  </button>
                </span>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>지도에서 건물을 눌러 동선을 선택하세요 (복수 선택 가능)</span>
            <button
              type="button"
              onClick={handleResetView}
              className="inline-flex items-center gap-1 font-semibold text-[#5B46F6] hover:underline"
            >
              <RotateCcw size={11} />
              <span>지도 보기 초기화</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

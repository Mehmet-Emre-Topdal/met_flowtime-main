import React from 'react';
import { useTranslation } from 'react-i18next';
import { GpsDto, GpsMajorMove, GpsMajorMoveUpdate } from '@/types/gps';
import { Button } from 'primereact/button';
import { LinkifiedText } from '@/components/LinkifiedText';

interface GpsDetailProps {
    gps: GpsDto;
    onEdit: () => void;
    onDelete: () => void;
    onUpdateMove: (moveId: string, updates: GpsMajorMoveUpdate) => void;
}

interface MajorMoveCounterProps {
    move: GpsMajorMove;
    onChangeRemaining: (remainingChange: number) => void;
}

const MajorMoveCounter = ({ move, onChangeRemaining }: MajorMoveCounterProps) => {
    const { t } = useTranslation();
    const target = move.targetCount ?? 0;
    const remaining = move.remainingCount ?? target;
    const progressPercent = target > 0 ? Math.round(((target - remaining) / target) * 100) : 0;

    return (
        <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="text-sm font-semibold text-[#1d1d22]" style={{ fontFamily: 'var(--font-mono)' }}>
                    {remaining}
                    <span className="text-[#b3b3bc] font-medium"> / {target}</span>
                    <span className="text-[11px] text-[#aeaeb8] font-medium ml-1.5 lowercase">{t("tasks.remaining")}</span>
                </div>
                <div className="flex gap-1.5">
                    <button
                        type="button"
                        onClick={() => onChangeRemaining(-1)}
                        disabled={remaining <= 0}
                        className="w-7 h-7 rounded-[8px] bg-[#7c6cd4] text-white text-lg leading-none flex items-center justify-center hover:brightness-95 transition-all disabled:opacity-40"
                        aria-label="decrement remaining"
                    >
                        −
                    </button>
                    <button
                        type="button"
                        onClick={() => onChangeRemaining(1)}
                        disabled={remaining >= target}
                        className="w-7 h-7 rounded-[8px] border border-[#e6e6ec] bg-[#ffffff] text-[#5d5d68] text-lg leading-none flex items-center justify-center hover:bg-[#f4f4f7] transition-colors disabled:opacity-40"
                        aria-label="increment remaining"
                    >
                        +
                    </button>
                </div>
            </div>
            <div className="h-1.5 bg-[#ededf2] rounded-full overflow-hidden">
                <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{ width: `${progressPercent}%`, background: move.isDone ? '#3f9d77' : '#7c6cd4' }}
                />
            </div>
        </div>
    );
};

const GpsDetail = ({ gps, onEdit, onDelete, onUpdateMove }: GpsDetailProps) => {
    const { t } = useTranslation();

    return (
        <div className="flex flex-col gap-4 w-full pb-10">
            <div className="bg-[#ffffff] border border-[#ededf2] rounded-2xl px-6 py-5 shadow-[0_1px_3px_rgba(20,20,40,0.05)] flex items-center justify-between gap-3">
                <h1 className="text-xl font-bold text-[#1d1d22] min-w-0 truncate">{gps.title}</h1>
                <div className="flex items-center gap-2 shrink-0">
                    <Button label={t("common.edit")} icon="pi pi-pencil" onClick={onEdit} className="bg-[#f4f4f7] border border-[#e2e2ea] text-[#1d1d22] px-3 py-2 rounded-lg text-xs hover:bg-[#ededf2]" />
                    <Button icon="pi pi-trash" onClick={onDelete} className="bg-[#f4f4f7] border border-[#e2e2ea] text-[#9494a0] hover:text-red-500 w-9 h-9 rounded-lg" />
                </div>
            </div>

            <div className="border border-[#d4ebe5] bg-[#f5fbf9] rounded-2xl px-6 py-5">
                <div className="flex items-center gap-2.5 mb-4">
                    <span className="w-[26px] h-[26px] rounded-[8px] bg-[#2f9183] text-white flex items-center justify-center text-sm font-extrabold shrink-0">G</span>
                    <div>
                        <div className="text-sm font-bold text-[#23766b]">{t("gps.goalLayer")}</div>
                        <div className="text-[11.5px] text-[#5f9a90]">{t("gps.goalLayerHint")}</div>
                    </div>
                </div>

                <div className="text-[11px] font-bold tracking-wider text-[#5f9a90] mb-2.5">{t("gps.goals").toUpperCase()}</div>
                <div className="flex flex-col gap-2">
                    {gps.goals.length === 0 && <p className="text-xs text-[#5f9a90]/70">{t("common.empty")}</p>}
                    {gps.goals.map((goal) => (
                        <div key={goal.id} className="flex items-center gap-2.5 text-sm text-[#2b2b32] bg-[#ffffff] border border-[#e4f0eb] rounded-lg px-3 py-2.5">
                            <i className="pi pi-check text-[#2f9183] text-[11px]" />
                            <span><LinkifiedText text={goal.text} /></span>
                        </div>
                    ))}
                </div>

                {gps.antiGoals.length > 0 && (
                    <>
                        <div className="text-[11px] font-bold tracking-wider text-[#b08a8a] mt-4 mb-2.5">{t("gps.antiGoals").toUpperCase()}</div>
                        <div className="flex flex-col gap-1.5">
                            {gps.antiGoals.map((anti, index) => (
                                <div key={index} className="flex items-center gap-2.5 text-[13.5px] text-[#7a6363]">
                                    <i className="pi pi-times text-[#c87a7a] text-[11px]" />
                                    <span><LinkifiedText text={anti} /></span>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>

            <div className="border border-[#d8e4f7] bg-[#f6f9fe] rounded-2xl px-6 py-5">
                <div className="flex items-center gap-2.5 mb-4">
                    <span className="w-[26px] h-[26px] rounded-[8px] bg-[#3f74c4] text-white flex items-center justify-center text-sm font-extrabold shrink-0">P</span>
                    <div>
                        <div className="text-sm font-bold text-[#345fa1]">{t("gps.planLayer")}</div>
                        <div className="text-[11.5px] text-[#6789c0]">{t("gps.planLayerHint")}</div>
                    </div>
                </div>

                <div className="text-[11px] font-bold tracking-wider text-[#6789c0] mb-2.5">{t("gps.majorMoves").toUpperCase()}</div>
                <div className="flex flex-col gap-2.5">
                    {gps.majorMoves.map((move, index) => (
                        <div key={move.id} className="border border-[#e4ecf8] rounded-xl px-3.5 py-3 bg-[#ffffff]">
                            <div className="flex items-center gap-2.5 flex-wrap">
                                <button
                                    type="button"
                                    onClick={() => onUpdateMove(move.id, { isDone: !move.isDone })}
                                    aria-pressed={move.isDone}
                                    aria-label={move.isDone ? t("gps.markMoveNotDone") : t("gps.markMoveDone")}
                                    className={`w-[22px] h-[22px] rounded-[7px] flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${move.isDone ? 'bg-[#3f9d77] text-white' : 'bg-[#ecf2fc] text-[#3f74c4] hover:bg-[#dce8fa]'}`}
                                    style={{ fontFamily: 'var(--font-mono)' }}
                                >
                                    {move.isDone ? <i className="pi pi-check text-[10px]" /> : index + 1}
                                </button>
                                <span className={`text-sm flex-1 min-w-[120px] break-words ${move.isDone ? 'text-[#9aa0a6] line-through' : 'text-[#1d1d22]'}`}>{move.title}</span>
                            </div>
                            {move.isNumeric && (
                                <div className="mt-3 pl-8">
                                    <MajorMoveCounter move={move} onChangeRemaining={(remainingChange) => onUpdateMove(move.id, { remainingChange })} />
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                {gps.crystalBall.length > 0 && (
                    <>
                        <div className="text-[11px] font-bold tracking-wider text-[#6789c0] mt-4 mb-2.5">{t("gps.crystalBall").toUpperCase()}</div>
                        <div className="flex flex-col gap-2">
                            {gps.crystalBall.map((scenario) => (
                                <div key={scenario.id} className="flex gap-3 items-stretch bg-[#ffffff] border border-[#e4ecf8] rounded-xl px-3.5 py-3">
                                    <div className="flex-1">
                                        <div className="text-[10.5px] font-bold text-[#c87a7a] tracking-wide mb-1">{t("gps.scenarioLabel")}</div>
                                        <div className="text-[13px] text-[#46464f] leading-snug"><LinkifiedText text={scenario.scenario} /></div>
                                    </div>
                                    {scenario.prevention && (
                                        <>
                                            <div className="w-px bg-[#eef0f3]" />
                                            <div className="flex-1">
                                                <div className="text-[10.5px] font-bold text-[#3f9d77] tracking-wide mb-1">{t("gps.preventionLabel")}</div>
                                                <div className="text-[13px] text-[#46464f] leading-snug"><LinkifiedText text={scenario.prevention} /></div>
                                            </div>
                                        </>
                                    )}
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>

            <div className="border border-[#f0e2c8] bg-[#fdf9f0] rounded-2xl px-6 py-5">
                <div className="flex items-center gap-2.5 mb-4">
                    <span className="w-[26px] h-[26px] rounded-[8px] bg-[#c87f2e] text-white flex items-center justify-center text-sm font-extrabold shrink-0">S</span>
                    <div>
                        <div className="text-sm font-bold text-[#a3681f]">{t("gps.systemLayer")}</div>
                        <div className="text-[11.5px] text-[#bd8e4e]">{t("gps.systemLayerHint")}</div>
                    </div>
                </div>

                {gps.system.tracking && (
                    <>
                        <div className="text-[11px] font-bold tracking-wider text-[#bd8e4e] mb-2">{t("gps.tracking").toUpperCase()}</div>
                        <div className="text-[13.5px] text-[#46464f] leading-relaxed bg-[#ffffff] border border-[#f3e8d3] rounded-lg px-3.5 py-3 whitespace-pre-wrap"><LinkifiedText text={gps.system.tracking} /></div>
                    </>
                )}

                {gps.system.reminders.length > 0 && (
                    <>
                        <div className="text-[11px] font-bold tracking-wider text-[#bd8e4e] mt-4 mb-2.5">{t("gps.reminders").toUpperCase()}</div>
                        <div className="flex flex-col gap-1.5">
                            {gps.system.reminders.map((reminder) => (
                                <div key={reminder.id} className="flex items-center gap-2.5 bg-[#ffffff] border border-[#f3e8d3] rounded-lg px-3 py-2.5">
                                    <span className="text-[12.5px] font-semibold text-[#c87f2e] bg-[#fbf3e6] rounded-md px-2 py-0.5 shrink-0" style={{ fontFamily: 'var(--font-mono)' }}>{reminder.time}</span>
                                    <span className="text-[12.5px] font-semibold text-[#7a6a4d] shrink-0">{t(`gps.days.${reminder.day}`)}</span>
                                    <span className="text-[13px] text-[#46464f] truncate">{reminder.label}</span>
                                </div>
                            ))}
                        </div>
                    </>
                )}

                {gps.system.accountability && (
                    <>
                        <div className="text-[11px] font-bold tracking-wider text-[#bd8e4e] mt-4 mb-2">{t("gps.accountability").toUpperCase()}</div>
                        <div className="text-[13.5px] text-[#46464f] leading-relaxed bg-[#ffffff] border border-[#f3e8d3] rounded-lg px-3.5 py-3 whitespace-pre-wrap"><LinkifiedText text={gps.system.accountability} /></div>
                    </>
                )}
            </div>
        </div>
    );
};

export default GpsDetail;

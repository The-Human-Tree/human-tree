/** The controls shared by every page. Icons are always drawn, never typed, so that they sit exactly in the middle. */
import type { ButtonHTMLAttributes } from 'react'
import { ArrowLeftRight, ArrowRight, ChevronLeft, ChevronRight, Maximize, Menu, Minus, Pause, Play, Plus, Search, X } from 'lucide-react'
const ICONS = { close: X, plus: Plus, minus: Minus, left: ChevronLeft, right: ChevronRight, arrow: ArrowRight, fit: Maximize, swap: ArrowLeftRight, play: Play, pause: Pause, menu: Menu, search: Search }
export type IconName = keyof typeof ICONS
export const Icon = ({ name, size = 20, fill }: { name: IconName; size?: number; fill?: boolean }) => { const I = ICONS[name]; return <I size={size} strokeWidth={2} fill={fill ? 'currentColor' : 'none'} aria-hidden="true" /> }
/** A button that shows only an icon. The label is read aloud, and appears when the pointer rests on it. */
export const IconButton = ({ icon, label, size, look = 'plain', tip = 'below', className = '', fill, ...rest }: { icon: IconName; label: string; size?: number; look?: 'plain' | 'raised' | 'solid'; tip?: 'below' | 'left' | 'above' | 'none'; fill?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) => <button type="button" {...rest} className={`icon-btn ${look} ${className}`} aria-label={label} data-tip={tip === 'none' ? undefined : label} data-side={tip}><Icon name={icon} size={size} fill={fill} /></button>

import type { CSSProperties, ComponentType, PointerEventHandler, ReactNode, RefObject } from 'react';

export interface GlassMaterialProps {
  refraction?: number;
  depth?: number;
  zoom?: number;
  dispersion?: number;
  frost?: number;
  saturation?: number;
  brightness?: number;
  shine?: number;
  lightAngle?: number;
  shadow?: number;
  followPointer?: boolean;
  showFps?: boolean;
  backdrop?: RefObject<HTMLElement | null>;
}

export interface GlassSurfaceProps extends GlassMaterialProps {
  children?: ReactNode;
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
  shape?: string;
  tint?: string;
  tintOpacity?: number;
  cutout?: boolean;
  bare?: boolean;
  elasticity?: number;
  interactive?: boolean;
  adaptive?: boolean;
  intro?: boolean;
  introDelay?: number;
  className?: string;
  style?: CSSProperties;
  onPointerDown?: PointerEventHandler<HTMLDivElement>;
  onClick?: () => void;
  'aria-label'?: string;
  'aria-hidden'?: boolean;
  'data-theme'?: 'light' | 'dark';
  'data-morph'?: string;
  role?: string;
}

export interface GlassGroupProps extends GlassMaterialProps {
  children?: ReactNode;
  merge?: number;
  className?: string;
  style?: CSSProperties;
}

export interface GlassLensProps {
  children?: ReactNode;
  control?: 'tabs' | 'segments' | 'slider' | 'switch';
  value?: number;
  width?: number;
  height?: number;
  inset?: number;
  tint?: string;
  opaque?: boolean;
  vibrant?: boolean;
  onChange?: (value: number) => void;
}

declare const GlassSurface: ComponentType<GlassSurfaceProps>;
export declare const GlassGroup: ComponentType<GlassGroupProps>;
export declare const GlassLens: ComponentType<GlassLensProps>;
export default GlassSurface;

import { useMediaQuery } from "./use-media-query";

/** Narrower than the `expanded` window class of `globals.css`. */
export const useIsMobile = () => useMediaQuery("(width < 840px)", false);

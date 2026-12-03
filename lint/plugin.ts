import { commentStyle, noLowValueComments } from "./comment-style.ts";
import { jsdocPlacement } from "./jsdoc-placement.ts";
import { resetToInitial } from "./reset-to-initial.ts";
import { topDownOrder } from "./top-down-order.ts";

export default {
  meta: { name: "tablecn" },
  rules: {
    "comment-style": commentStyle,
    "jsdoc-placement": jsdocPlacement,
    "no-low-value-comments": noLowValueComments,
    "reset-to-initial": resetToInitial,
    "top-down-order": topDownOrder,
  },
};

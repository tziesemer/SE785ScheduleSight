// src/theme/theme.js

import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    mode: "dark",
    background: {
      default: "#121018",
      paper: "#19152a",
    },

    primary: {
      main: "#8b5cf6",
    },

    secondary: {
      main: "#7c4ee8",
    },

    text: {
      primary: "#ffffff",
      secondary: "#9690b4",
    },
  },
});

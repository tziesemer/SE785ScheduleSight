// src/theme/theme.js
//
// One place to make MUI components look like the rest of the app.
// so MUI pages (Workers) and plain-CSS pages (Workstations) match.

import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    background: {
      default: "#f8f8f8", // page background (.page-container)
      paper: "#ffffff",   // cards, tables, dialogs (.table-card)
    },

    primary: {
      main: "#e57d47",
      contrastText: "#ffffff",
    },

    secondary: {
      main: "#161d3c",
    },

    text: {
      primary: "#111827",   // .page-title
      secondary: "#6b7280", // table headers
    },

    divider: "#e5e7eb",
  },

  // Same font stack as styles/auth.css, so MUI text matches the plain-CSS pages.
  typography: {
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, sans-serif",
  },

  shape: {
    borderRadius: 8,
  },

  components: {
    MuiButton: {
      styleOverrides: {
        root: { textTransform: "none", fontWeight: 600 },
      },
    },

    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: 16,
          border: "1px solid #e5e7eb",
          boxShadow: "none",
        },
      },
    },

    MuiTableCell: {
      styleOverrides: {
        head: { color: "#6b7280", fontSize: 14, fontWeight: 600 },
      },
    },
  },
});
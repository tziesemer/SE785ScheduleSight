import { Box, CircularProgress } from "@mui/material";

function PageLoader({ minHeight = 240 }) {
    return (
        <Box role="status" aria-label="Loading" sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            width: "100%",
            minHeight,
        }}>
            <CircularProgress />
        </Box>
    )
}

export default PageLoader;
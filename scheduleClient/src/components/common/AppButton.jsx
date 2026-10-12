import { Button } from "@mui/material";

// Shared button. The color now comes from theme.palette.primary
// (the orange in theme.js).
function AppButton(props) {
    return (
        <Button
            variant="contained"
            disableElevation
            {...props}
            sx={{
                px: 2.5,
                py: 1.25,
                ...props.sx,
            }}
        />
    );
}

export default AppButton;
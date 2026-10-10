import { Button } from "@mui/material";

function AppButton(props) {
    return (
        <Button
            {...props}
            sx={{
                borderRadius: "9px",
                textTransform: "none",
                fontWeight: 600,
                background:
                    "linear-gradient(90deg,#7c4ee8,#8b5cf6)",

                "&:hover": {
                    background:
                        "linear-gradient(90deg,#6d3fe0,#7c4ee8)",
                },
            }}
        />
    );
}

export default AppButton;
import { TextField } from "@mui/material";

function AppInput(props) {
    return (
        <TextField
            {...props}
            sx={{
                "& .MuiOutlinedInput-root": {
                    background: "#19152a",

                    "& fieldset": {
                        borderColor: "#2a2440",
                    },

                    "&:hover fieldset": {
                        borderColor: "#8b5cf6",
                    },

                    "&.Mui-focused fieldset": {
                        borderColor: "#8b5cf6",
                    },
                },
            }}
        />
    );
}

export default AppInput;
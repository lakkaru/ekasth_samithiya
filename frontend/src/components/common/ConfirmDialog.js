import React from "react"
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material"

export default function ConfirmDialog({
  open,
  title = "ඉවත් කිරීම තහවුරු කරන්න",
  message,
  details = "",
  confirmLabel = "ඉවත් කරන්න",
  cancelLabel = "අවලංගු කරන්න",
  confirmColor = "error",
  loading = false,
  onClose,
  onConfirm,
}) {
  return (
    <Dialog
      open={Boolean(open)}
      onClose={() => {
        if (!loading && onClose) onClose()
      }}
      maxWidth="xs"
      fullWidth
    >
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        {message && <Typography>{message}</Typography>}
        {details && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {details}
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button
          onClick={onConfirm}
          color={confirmColor}
          variant="contained"
          disabled={loading}
          startIcon={
            loading ? <CircularProgress size={16} color="inherit" /> : null
          }
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

import * as React from "react"
import Paper from "@mui/material/Paper"
import Table from "@mui/material/Table"
import TableBody from "@mui/material/TableBody"
import TableCell from "@mui/material/TableCell"
import TableContainer from "@mui/material/TableContainer"
import TableHead from "@mui/material/TableHead"
import TablePagination from "@mui/material/TablePagination"
import TableRow from "@mui/material/TableRow"
import { Typography } from "@mui/material"

export default function StickyHeadTable({
 columnsArray,
  dataArray,
  headingAlignment,
  dataAlignment,
  firstPage,
  totalRow = true,
  footerRow = null,
  footerRows = null,
  hidePagination = false,
  headBorder = false,
  borders = false,
  resetPageKey,
}) {
  const data = Array.isArray(dataArray) ? dataArray : []
  const [page, setPage] = React.useState(0)
  const [rowsPerPage, setRowsPerPage] = React.useState(firstPage || 10)

  React.useEffect(() => {
    if (page > 0 && data.length <= page * rowsPerPage) {
      setPage(0)
    }
  }, [data.length, page, rowsPerPage])

  React.useEffect(() => {
    if (resetPageKey !== undefined) {
      setPage(0)
    }
  }, [resetPageKey])

  const handleChangePage = (event, newPage) => {
    setPage(newPage)
  }

  const handleChangeRowsPerPage = event => {
    setRowsPerPage(+event.target.value)
    setPage(0)
  }

  const renderRowCells = (row) =>
    columnsArray.map(column => {
      const value = row[column.id]
      return (
        <TableCell
          key={column.id}
          align={column.align || dataAlignment || "right"}
          sx={{
            padding: "4px",
            borderLeft: borders ? ".5px solid black" : "none",
            borderRight: borders ? ".5px solid black" : "none",
          }}
        >
          {column.format && typeof value === "string"
            ? column.format(value)
            : value}
        </TableCell>
      )
    })

  const getRowSx = (isTotalStyled, hasClick) => ({
    border: borders ? "1px solid black" : "none",
    borderBottom: isTotalStyled
      ? "2px solid rgba(224, 224, 224, 1)"
      : "1px solid rgba(224, 224, 224, 0.5)",
    cursor: hasClick ? "pointer" : "default",
    fontWeight: isTotalStyled ? "bold" : "normal",
    backgroundColor: isTotalStyled ? "#00897b" : "inherit",
    color: isTotalStyled ? "white" : "inherit",
    "&:hover": {
      backgroundColor: isTotalStyled
        ? "#00695c !important"
        : "rgba(0, 0, 0, 0.04) !important",
    },
    "&:hover .MuiTableCell-root": {
      color: isTotalStyled ? "white !important" : "inherit",
    },
    "& .MuiTableCell-root": {
      color: isTotalStyled ? "white" : "inherit",
      fontSize: isTotalStyled ? "0.95rem" : "0.875rem",
    },
  })

  return (
    <Paper sx={{ width: "100%", overflow: "hidden" }}>
      <TableContainer>
        <Table stickyHeader aria-label="sticky table">
          <TableHead >
            <TableRow >
              {columnsArray.map(column => (
                <TableCell
                  key={column.id}
                  align={column.align || headingAlignment || "right"}
                  sx={{
                    padding: "4px",
                    border: headBorder ? "1px solid black" : "none",
                    fontWeight: "bold",
                    minWidth: column.minWidth,
                  }}
                >
                  {column.label}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {(hidePagination
              ? data
              : data.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
            ).map((row, index) => {
                const hasFooter = Boolean(footerRow) || (Array.isArray(footerRows) && footerRows.length > 0)
                const absoluteIndex = hidePagination ? index : page * rowsPerPage + index
                const isLastRow = !hasFooter && absoluteIndex + 1 === data.length
                const isTotalStyled = isLastRow && totalRow
                return (
                  <TableRow
                    hover
                    role="checkbox"
                    tabIndex={-1}
                    key={index}
                    onClick={() => row.onClick && row.onClick()}
                    sx={{
                      ...getRowSx(isTotalStyled, Boolean(row.onClick)),
                      backgroundColor: isLastRow
                        ? totalRow
                          ? "#00897b"
                          : "#f5f5f5"
                        : "inherit",
                      borderBottom: isLastRow
                        ? "2px solid rgba(224, 224, 224, 1)"
                        : "1px solid rgba(224, 224, 224, 0.5)",
                      fontWeight: isLastRow ? "bold" : "normal",
                      "&:hover": {
                        backgroundColor: isLastRow
                          ? totalRow
                            ? "#00695c !important"
                            : "#eeeeee !important"
                          : "rgba(0, 0, 0, 0.04) !important",
                      },
                    }}
                  >
                    {renderRowCells(row)}
                  </TableRow>
                )
              })}
            {footerRow && (
              <TableRow
                hover
                tabIndex={-1}
                key="footer-total-row"
                sx={getRowSx(true, false)}
              >
                {renderRowCells(footerRow)}
              </TableRow>
            )}
            {Array.isArray(footerRows) &&
              footerRows.map((fRow, fIdx) => (
                <TableRow
                  hover
                  tabIndex={-1}
                  key={`footer-total-row-${fIdx}`}
                  sx={{
                    ...getRowSx(Boolean(fRow.isNetTotal), false),
                    ...(fRow.rowSx || {}),
                  }}
                >
                  {renderRowCells(fRow)}
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </TableContainer>
      {!hidePagination && (
        <TablePagination
          rowsPerPageOptions={[firstPage || 10, 25, 100]}
          component="div"
          count={data.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
        />
      )}
    </Paper>
  )
}

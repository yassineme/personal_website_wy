'use strict';
function rowsOf(sheet){const rows=[];for(const block of sheet?.data||[])for(const[r,row]of(block.rowData||[]).entries()){const n=(block.startRow||0)+r;rows[n]??=[];for(const[c,cell]of(row?.values||[]).entries())rows[n][(block.startColumn||0)+c]=cell;}return rows;}
const value=v=>v===null||v===undefined?{}:{userEnteredValue:typeof v==='number'?{numberValue:v}:typeof v==='boolean'?{boolValue:v}:{stringValue:String(v)}};
function updateCell(sheetId,row,col,v){return {updateCells:{range:{sheetId,startRowIndex:row,endRowIndex:row+1,startColumnIndex:col,endColumnIndex:col+1},rows:[{values:[v]}],fields:'userEnteredValue'}};}
module.exports={rowsOf,value,updateCell};

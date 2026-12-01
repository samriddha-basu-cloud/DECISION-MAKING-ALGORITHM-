#include "tableWriter.h"

TableWriter::TableWriter(int row, int column, bool isVheader, bool isHheader)
{
    _table = std::vector<std::vector<QString>>(row,std::vector<QString>(column,""));
    this->isVheader = isVheader;
    this->isHheader = isHheader;
    this->_rows = row;
    this->_columns = column;
}

void TableWriter::insertDataAt(int x, int y, const QString &value)
{
    if(isVheader)y=y+1;
    if(isHheader)x=x+1;
    insertAt(x,y,value);
}

void TableWriter::insertDataAt(int x, int y, const double &value, int precision)
{
    if(isVheader)y=y+1;
    if(isHheader)x=x+1;
    insertAt(x,y,value,precision);
}

void TableWriter::insertDataAt(int x, int y, const int &value)
{
    if(isVheader)y=y+1;
    if(isHheader)x=x+1;
    insertAt(x,y,value);
}

void TableWriter::insertHheaderAt(int index, const QString &value)
{
    if(isHheader){
        if(isVheader){
            index = index+1;
        }
        insertAt(0,index,value);
    }
}

void TableWriter::insertHheaderAt(int index, const double &value, int precision)
{
    if(isHheader){
        if(isVheader){
            index = index+1;
        }
        insertAt(0,index,value,precision);
    }
}

void TableWriter::insertHheaderAt(int index, const int &value)
{
    if(isHheader){
        if(isVheader){
            index = index+1;
        }
        insertAt(0,index,value);
    }
}

void TableWriter::insertVheaderAt(int index, const QString &value)
{
    if(isVheader){
        if(isHheader){
            index = index+1;
        }
        insertAt(index,0,value);
    }
}

void TableWriter::insertVheaderAt(int index, const double &value, int precision)
{
    if(isVheader){
        if(isHheader){
            index = index+1;
        }
        insertAt(index,0,value,precision);
    }
}

void TableWriter::insertVheaderAt(int index, const int &value)
{
    if(isVheader){
        if(isHheader){
            index = index+1;
        }
        insertAt(index,0,value);
    }
}

void TableWriter::insertTopLeft(const QString &value)
{
    if(isVheader && isHheader){
        _table[0][0]=value;
    }
}

QString TableWriter::getTable(){
    QString table;
    table.append("<table>");
    for(int row=0;row<_rows;row++){
        table.append("<tr>");
        for(int column=0;column<_columns;column++){
            if(isVheader && column==0 ){
                table.append("<td class=\"htd\" >"+_table[row][column]+"</td>");
            }
            else if(isHheader && row==0 ){
                table.append("<td class=\"htd\" >"+_table[row][column]+"</td>");
            }
            else table.append("<td>"+_table[row][column]+"</td>");
        }
        table.append("</tr>");
    }
    table.append("</table>");
    return table;
}

void TableWriter::clearAll(){
    _table = std::vector<std::vector<QString>>(_rows,std::vector<QString>(_columns,""));
}

void TableWriter::clearData()
{
    if(!isVheader && !isHheader){
        _table = std::vector<std::vector<QString>>(_rows,std::vector<QString>(_columns,""));
    }
    else{
        if(isVheader && isHheader){
            for(int row=1;row<_rows;row++){
                for(int column=1;column<_columns;column++){
                    _table[row][column].clear();
                }
            }
        }
        else{
            if(isVheader){
                for(int row=0;row<_rows;row++){
                    for(int column=1;column<_columns;column++){
                        _table[row][column].clear();
                    }
                }
            }

            if(isHheader){
                for(int row=1;row<_rows;row++){
                    for(int column=0;column<_columns;column++){
                        _table[row][column].clear();
                    }
                }
            }
        }
    }
}

void TableWriter::resize(int row, int column, bool isVheader, bool isHheader)
{
    _table = std::vector<std::vector<QString>>(row,std::vector<QString>(column,""));
    this->isVheader = isVheader;
    this->isHheader = isHheader;
    this->_rows = row;
    this->_columns = column;
}

void TableWriter::insertAt(int x, int y, const QString &value)
{
    appendDataInCell(x,y,value);
}

void TableWriter::insertAt(int x, int y, const double &value, int precision)
{
    appendDataInCell(x,y,QString::number(value,'f',precision));
}

void TableWriter::insertAt(int x, int y, const int &value)
{
    appendDataInCell(x,y,QString::number(value));
}

void TableWriter::appendDataInCell(int x, int y, const QString &value)
{
    if(_table[x][y].isEmpty())  _table[x][y]= value;
    else _table[x][y] += ","+value;
}

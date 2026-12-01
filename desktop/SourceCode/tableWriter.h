#ifndef TABLEWRITER_H
#define TABLEWRITER_H

#include<QString>
#include<vector>

class TableWriter
{
public:
    TableWriter(int row,int column,bool isVheader,bool isHheader);
    void insertDataAt(int x,int y,const QString & value);
    void insertDataAt(int x,int y, const double & value,int precision);
    void insertDataAt(int x,int y, const int & value);
    void insertHheaderAt(int index,const QString & value);
    void insertHheaderAt(int index, const double & value,int precision);
    void insertHheaderAt(int index, const int & value);
    void insertVheaderAt(int index,const QString & value);
    void insertVheaderAt(int index, const double & value,int precision);
    void insertVheaderAt(int index, const int & value);
    void insertTopLeft(const QString & value);
    QString getTable();
    void clearAll();
    void clearData();
    void resize(int row,int column,bool isVheader,bool isHheader);

private:
    void insertAt(int x,int y,const QString & value);
    void insertAt(int x,int y, const double & value,int precision);
    void insertAt(int x,int y, const int & value);
    void appendDataInCell(int x,int y,const QString & value);
    bool isVheader = false;
    bool isHheader = false;
    std::vector<std::vector<QString>> _table;
    int _rows = 0;
    int _columns =0;
};

#endif // TABLEWRITER_H

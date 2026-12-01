#include "tablelistmodel.h"
#include<QDebug>
#include<QGuiApplication>
#include<QClipboard>
#include<QMimeData>

TableListModel::TableListModel(QObject *parent)
    : QAbstractTableModel(parent)
{
    _userDefinedVerticalHeaderList = std::vector<QString>(m_rows,"null");
    _userDefinedHorizontalHeaderList = std::vector<QString>(m_columns,"null");
    _dataList =  std::vector< std::vector<std::vector<QString>>>
        (m_dataListCount,std::vector<std::vector<QString>>
         (m_rows,std::vector<QString>(m_columns,m_defaultDataText)));
}

TableListModel::~TableListModel()
{

}

QVariant TableListModel::headerData(int section, Qt::Orientation orientation, int role) const
{
    Q_UNUSED(role)
    QString header = _getUserDefinedHeader(orientation,section);
    return header;
}

bool TableListModel::setHeaderData(int section, Qt::Orientation orientation, const QVariant &value, int role)
{
    QModelIndex index;
    if(orientation==Qt::Vertical) index = this->index(section,0);
    else index = this->index(0,section);

    if(index.isValid()){
        if (value != headerData(section, orientation, role)) {
            if(orientation==Qt::Vertical){
                _userDefinedVerticalHeaderList[section] = value.toString();
            }
            else{
                _userDefinedHorizontalHeaderList[section] = value.toString();
            }
            emit headerDataChanged(orientation, section, section);
            return true;
        }
    }

    return false;
}

QVariant TableListModel::data(const QModelIndex &index, int role) const
{
    Q_UNUSED(role);
    if(index.isValid()){
        return _dataList.at(m_currentDataIndex).at(index.row()).at(index.column());
    }
    else return QVariant();
}

bool TableListModel::setData(const QModelIndex &index, const QVariant &value, int role)
{
    if (data(index, role) != value) {
        _dataList[m_currentDataIndex][index.row()][index.column()] = value.toString();
        emit dataChanged(index, index, {role,Qt::DisplayRole});
        return true;
    }
    return false;
}

bool TableListModel::setData(int row, int column, const QVariant &value, int role)
{
    QModelIndex index = this->index(row,column);
    if(index.isValid()) return setData(index,value,role);
    else return false;
}

Qt::ItemFlags TableListModel::flags(const QModelIndex &index) const
{
    if (!index.isValid()) return Qt::NoItemFlags;
    return QAbstractItemModel::flags(index) | Qt::ItemIsEditable;
}

void TableListModel::setRows(const int &newRows)
{
    if (m_rows == newRows) return;
    if(newRows > m_rows){
        beginInsertRows(QModelIndex(),m_rows,newRows-1);
        for(int i=m_rows;i<newRows;i++){
            _userDefinedVerticalHeaderList.push_back("null");
            for(int listItem=0;listItem<m_dataListCount; listItem++){
                _dataList[listItem].push_back(std::vector<QString>(m_columns,m_defaultDataText));
            }
        }
        endInsertRows();
    }
    else{
        beginRemoveRows(QModelIndex(),newRows,m_rows-1);
        for(int i=newRows;i<m_rows;i++){
            _userDefinedVerticalHeaderList.pop_back();
            for(int listItem=0;listItem<m_dataListCount; listItem++)
                _dataList[listItem].pop_back();
        }
        endRemoveRows();
    }
    m_rows = newRows;
    emit rowsChanged();
}

void TableListModel::setColumns(const int &newColumns)
{
    if (m_columns == newColumns) return;
    if(newColumns > m_columns){
        beginInsertColumns(QModelIndex(),m_columns,newColumns-1);
        for(int i=m_columns;i<newColumns;i++){
            _userDefinedHorizontalHeaderList.push_back("null");
            for(int i=0;i<m_rows;i++){
                for(int listItem=0;listItem<m_dataListCount; listItem++)
                    _dataList[listItem][i].push_back(m_defaultDataText);
            }
        }
        endInsertColumns();
    }
    else{
        beginRemoveColumns(QModelIndex(),newColumns,m_columns-1);
        for(int i=newColumns;i<m_columns;i++){
            _userDefinedHorizontalHeaderList.pop_back();
            for(int i=0;i<m_rows;i++){
                for(int listItem=0;listItem<m_dataListCount; listItem++)
                    _dataList[listItem][i].pop_back();
            }
        }
        endRemoveColumns();
    }
    m_columns = newColumns;
    emit columnsChanged();
}


int TableListModel::rows() const
{
    return m_rows;
}

int TableListModel::columns() const
{
    return m_columns;
}

int TableListModel::rowCount(const QModelIndex &parent) const
{
    Q_UNUSED(parent)
    return m_rows;
}

int TableListModel::columnCount(const QModelIndex &parent) const
{
    Q_UNUSED(parent)
    return m_columns;
}


QString TableListModel::defaultVHeaderText() const
{
    return m_defaultVHeaderText;
}

void TableListModel::setDefaultVHeaderText(const QString &newDefaultVHeaderText)
{
    if (m_defaultVHeaderText == newDefaultVHeaderText)
        return;
    m_defaultVHeaderText = newDefaultVHeaderText;
    emit defaultVHeaderTextChanged();
}

QString TableListModel::defaultHHeaderText() const
{
    return m_defaultHHeaderText;
}

void TableListModel::setDefaultHHeaderText(const QString &newDefaultHHeaderText)
{
    if (m_defaultHHeaderText == newDefaultHHeaderText)
        return;
    m_defaultHHeaderText = newDefaultHHeaderText;
    emit defaultHHeaderTextChanged();
}

QString TableListModel::defaultDataText() const
{
    return m_defaultDataText;
}

void TableListModel::setDefaultDataText(const QString &newDefaultDataText)
{
    if (m_defaultDataText == newDefaultDataText)return;
    m_defaultDataText = newDefaultDataText;
    emit defaultDataTextChanged();
}

bool TableListModel::showHeaderIndex() const
{
    return m_showHeaderIndex;
}

void TableListModel::setShowHeaderIndex(bool newShowHeaderIndex)
{
    if (m_showHeaderIndex == newShowHeaderIndex) return;
    m_showHeaderIndex = newShowHeaderIndex;
    emit showHeaderIndexChanged();
}

int TableListModel::dataListCount() const
{
    return m_dataListCount;
}

void TableListModel::setDataListCount(int newDataListCount)
{
    if(newDataListCount<=0 || m_dataListCount == newDataListCount)return;
    m_dataListCount = newDataListCount;
    _dataList.resize(m_dataListCount,std::vector<std::vector<QString>>(m_rows,std::vector<QString>(m_columns,m_defaultDataText)));
    emit dataListCountChanged();
}

int TableListModel::currentDataIndex() const
{
    return m_currentDataIndex;
}

void TableListModel::setCurrentDataIndex(int newCurrentDataIndex)
{
    if (m_currentDataIndex == newCurrentDataIndex) return;
    m_currentDataIndex = newCurrentDataIndex;
    emit dataChanged(this->index(0,0),this->index(m_rows-1,m_columns-1));
    emit currentDataIndexChanged();
}

const std::vector<std::vector<std::vector<QString> > > &TableListModel::getData(){
    return _dataList;
}

void TableListModel::setData(const std::vector<std::vector<std::vector<QString> > > &data)
{
    _dataList = data;
}

QString TableListModel::_getUserDefinedHeader(Qt::Orientation orientation, int index) const{
    if(index>=0){
        if(orientation==Qt::Vertical){
            if(_userDefinedVerticalHeaderList.size()>index){

                if(_userDefinedVerticalHeaderList.at(index)=="null"){
                    if(m_showHeaderIndex)
                        _userDefinedVerticalHeaderList[index] = m_defaultVHeaderText+" "+QString::number(index+1);
                    else _userDefinedVerticalHeaderList[index] = m_defaultVHeaderText;
                }
                return _userDefinedVerticalHeaderList.at(index);

            }
        }
        else{
            if(_userDefinedHorizontalHeaderList.size()>index){

                if(_userDefinedHorizontalHeaderList.at(index)=="null"){
                    if(m_showHeaderIndex)
                        _userDefinedHorizontalHeaderList[index] = m_defaultHHeaderText+" "+QString::number(index+1);
                    else _userDefinedHorizontalHeaderList[index] = m_defaultHHeaderText;
                }
                return _userDefinedHorizontalHeaderList.at(index);

            }
        }
    }
    return QString();
}

bool TableListModel::pasteDataFronClipboard(int row, int column, bool inverted)
{
    QClipboard * clipboard =  qApp->clipboard();
    QString data  = clipboard->text();
    bool containRows = data.contains("\n");
    bool containColumns= data.contains("\t");

    if(!inverted){

        if(containColumns && containRows){
            QStringList rows = data.trimmed().split("\n");
            for(int r=0;r<rows.size(); r++){

                QStringList columns = rows.at(r).trimmed().split("\t");
                for(int c=0;c<columns.size();c++){
                    setData(r+row,c+column,columns.at(c));
                }
            }
        }
        else if(containColumns){
            QStringList columns = data.trimmed().split("\t");
            for(int c=0;c<columns.size();c++){
                setData(row,c+column,columns.at(c));
            }
        }
        else if(containRows){
            QStringList rows = data.trimmed().split("\n");
            for(int r=0;r<rows.size(); r++){
                setData(r+row,column,rows.at(r));
            }
        }
    }
    else{

        if(containColumns && containRows){
            QStringList rows = data.trimmed().split("\n");
            for(int r=0;r<rows.size(); r++){
                QStringList columns = rows.at(r).trimmed().split("\t");
                for(int c=0;c<columns.size();c++){
                    setData(c+column,r+row,columns.at(c));
                }
            }
        }
        else if(containColumns){
            QStringList columns = data.trimmed().split("\t");
            for(int c=0;c<columns.size();c++){
                setData(c+column,row,columns.at(c));
            }
        }
        else if(containRows){
            QStringList rows = data.trimmed().split("\n");
            for(int r=0;r<rows.size(); r++){
                setData(column,r+row,rows.at(r));
            }
        }
    }
    return containRows || containColumns;
}

bool TableListModel::pasteHeaderDataFronClipboard(int index, Qt::Orientation orientation)
{
    QClipboard * clipboard =  qApp->clipboard();
    QString data  = clipboard->text();
    bool containRows = data.contains("\n");
    bool containColumns= data.contains("\t");

    if(containColumns && containRows){
        QStringList rows = data.trimmed().split("\n");
        if(rows.isEmpty())return false;
        if(orientation==Qt::Horizontal){
            QStringList columns = rows.at(0).trimmed().split("\t");
            for(int c=0;c<columns.size();c++){
                setHeaderData(c+index,orientation,columns.at(c));
            }
        }
        else{
            QStringList columns;
            for(int r=0;r<rows.size();r++){
                columns = rows.at(r).trimmed().split("\t");
                if(columns.isEmpty())return false;
                setHeaderData(r+index,orientation,columns.first());
            }
        }
    }
    else if(containColumns){
        QStringList columns = data.trimmed().split("\t");
        for(int c=0;c<columns.size();c++){
            setHeaderData(c+index,orientation,columns.at(c));
        }
    }
    else if(containRows){
        QStringList rows = data.trimmed().split("\n");
        for(int r=0;r<rows.size(); r++){
            setHeaderData(r+index,orientation,rows.at(r));
        }
    }
    return containRows || containColumns;
}


void TableListModel::copyTableToClipboard()
{
    if(m_rows>0 && m_columns>0){
        QString tableData;
        QString html;
        // topleft empty cell
        tableData.append("\t");
        html.append(R"(
<style>
    td{
       text-align: center;
       margin : 0;
       padding:5px;
       border: 2px solid black;
       color:black;
       background-color:white;
    }
    table {
        border-collapse: collapse;
        border-spacing: 0px;
    }
   p{
        padding-left:3px;
        padding-right:3px;
        max-width: fit-content;
        font-weight: bold;
        color:black;
        background-color:white;
    }
    .htd{
        background-color:cyan;
    }
</style>
<table><tr><td class="htd"></td> )");
        // copy horizontal header
        for(int c=0;c<m_columns; c++){
            tableData.append("\t"+_userDefinedHorizontalHeaderList.at(c));
            html.append("<td class=\"htd\">"+_userDefinedHorizontalHeaderList.at(c)+"</td>");
        }
        html.append("</tr>");

        for(int r=0;r<m_rows; r++){
            html.append("<tr><td class=\"htd\">"+_userDefinedVerticalHeaderList.at(r)+"</td>");
            tableData.append("\n"+_userDefinedVerticalHeaderList.at(r));
            for(int c=0;c<m_columns; c++){
                tableData.append("\t"+_dataList[m_currentDataIndex][r][c]);
                html.append("<td>"+_dataList[m_currentDataIndex][r][c]+"</td>");
            }
            html.append("</tr>");
        }
        html.append("</table>");
        QClipboard * clipboard =  qApp->clipboard();
        QMimeData * mimeData = new QMimeData();
        mimeData->setHtml(html);
        mimeData->setText(tableData);
        clipboard->setMimeData(mimeData);
    }
}



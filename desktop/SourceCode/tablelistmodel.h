#ifndef TABLELISTMODEL_H
#define TABLELISTMODEL_H

#include <QAbstractTableModel>
#include<vector>

class TableListModel : public QAbstractTableModel
{
    Q_OBJECT
    Q_PROPERTY(int rows READ rows WRITE setRows NOTIFY rowsChanged)
    Q_PROPERTY(int columns READ columns WRITE setColumns NOTIFY columnsChanged)
    Q_PROPERTY(QString defaultVHeaderText READ defaultVHeaderText WRITE setDefaultVHeaderText NOTIFY defaultVHeaderTextChanged)
    Q_PROPERTY(QString defaultHHeaderText READ defaultHHeaderText WRITE setDefaultHHeaderText NOTIFY defaultHHeaderTextChanged)
    Q_PROPERTY(QString defaultDataText READ defaultDataText WRITE setDefaultDataText NOTIFY defaultDataTextChanged)
    Q_PROPERTY(bool showHeaderIndex READ showHeaderIndex WRITE setShowHeaderIndex NOTIFY showHeaderIndexChanged)
    Q_PROPERTY(int dataListCount READ dataListCount WRITE setDataListCount NOTIFY dataListCountChanged)
    Q_PROPERTY(int currentDataIndex READ currentDataIndex WRITE setCurrentDataIndex NOTIFY currentDataIndexChanged)
public:
    explicit TableListModel(QObject *parent = nullptr);
    ~TableListModel();
    // Header:
    QVariant headerData(int section, Qt::Orientation orientation, int role = Qt::DisplayRole) const override;
    Q_INVOKABLE bool setHeaderData(int section, Qt::Orientation orientation, const QVariant &value, int role = Qt::EditRole) override;
    // Basic functionality:
    int rowCount(const QModelIndex &parent = QModelIndex()) const override;
    int columnCount(const QModelIndex &parent = QModelIndex()) const override;
    QVariant data(const QModelIndex &index, int role = Qt::DisplayRole) const override;
    // Editable:
    bool setData(const QModelIndex & index, const QVariant &value,int role = Qt::EditRole) override;
    Q_INVOKABLE bool setData(int row,int column, const QVariant &value,int role = Qt::EditRole);
    Qt::ItemFlags flags(const QModelIndex& index) const override;
    Q_INVOKABLE bool pasteDataFronClipboard(int row, int column, bool inverted);
    Q_INVOKABLE bool pasteHeaderDataFronClipboard(int index, Qt::Orientation orientation);
    Q_INVOKABLE void copyTableToClipboard();


    int rows() const;
    void setRows(const int &newRows);
    int columns() const;
    void setColumns(const int &newColumns);
    QString defaultVHeaderText() const;
    void setDefaultVHeaderText(const QString &newDefaultVHeaderText);
    QString defaultHHeaderText() const;
    void setDefaultHHeaderText(const QString &newDefaultHHeaderText);
    QString defaultDataText() const;
    void setDefaultDataText(const QString &newDefaultDataText);
    bool showHeaderIndex() const;
    void setShowHeaderIndex(bool newShowHeaderIndex);
    int dataListCount() const;
    void setDataListCount(int newDataListCount);
    int currentDataIndex() const;
    void setCurrentDataIndex(int newCurrentDataIndex);
    const std::vector< std::vector<std::vector<QString>>> & getData();
    void setData(const std::vector< std::vector<std::vector<QString>>>  & data);

signals:
    void rowsChanged();
    void columnsChanged();
    void defaultVHeaderTextChanged();
    void defaultHHeaderTextChanged();
    void defaultDataTextChanged();
    void showHeaderIndexChanged();
    void dataListCountChanged();
    void currentDataIndexChanged();

private:
    mutable std::vector<QString>  _userDefinedVerticalHeaderList;
    mutable std::vector<QString>  _userDefinedHorizontalHeaderList;
    QString _getUserDefinedHeader(Qt::Orientation orientation, int index)const;
    std::vector< std::vector<std::vector<QString>>> _dataList;
    int m_rows=0;
    int m_columns=0;
    int m_dataListCount = 1; // should be minimum one
    int m_currentDataIndex = 0;
    QString m_defaultVHeaderText;
    QString m_defaultHHeaderText;
    QString m_defaultDataText;
    bool m_showHeaderIndex=false;
};
Q_DECLARE_METATYPE(TableListModel);

#endif // TABLELISTMODEL_H

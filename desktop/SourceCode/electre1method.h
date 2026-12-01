#ifndef ELECTRE1METHOD_H
#define ELECTRE1METHOD_H

#include <QObject>
#include<macro.h>
#include<tablemodel.h>
#include<mainwindow.h>
#include<typedef.h>
#include<QTemporaryFile>


class Electre1Method : public QObject
{
    Q_OBJECT
    DECLARE_POINTER_PROPERTY( TableModel,dataModel,DataModel);
public:
    explicit Electre1Method(QObject *parent = nullptr);
    ~Electre1Method();
    Q_INVOKABLE QString calculate(int alternative, int criteria,int subgroup,QString weigths,bool resultOnly);
    Q_INVOKABLE void setExampleDecisionMakerData();
    Q_INVOKABLE void plotGraph();
    Q_INVOKABLE void clear();
    Q_INVOKABLE QString stepsFilePath();
    Q_INVOKABLE void saveStepsToFile(QString fileName);
    Q_INVOKABLE bool hasSteps(){ return _hasSteps; }

signals:
    void errorOccured(QString errorString);
    void invalidDataInCell(int criteriaIndex,int alternativeIndex);

private:
    int _alternatives= 0; // input
    int _criteria=0; // input
    int _subGroup=0; // input
    QString _weightData; // input
    vector3D<double> decisionMaker; // input
    vector1D<double> weights; // input
    vector2D<bool> _mMat;
    std::multimap<double,int> _rankingMap; // <score , index>
    MainWindow * fdgLayoutWindow;

    void computeElectre();
    QString getRank();
    bool verifyWeights();
    bool verifyDecisionMakerTable();
    bool getSubgroup(const QString & subGroupString,vector1D<double> & resuls);
    bool getDecisionMakerFromDataModel( vector3D<double> & decisonMaker);
    void writeStep(const QString &data, bool para=false);



    vector3D<double> getWeightMultipliedMatrix(vector1D<double>& weights
                                               , vector3D<double> & decisionMatrix);

    vector2D<double> getMPolorConAndDiscSet(vector3D<double> & multipliedMatrix);

    vector3D<int>  getConcordanceTabularMatrixFromConAndDiscSet( vector2D<double> & conAndDiscSet);

    vector2D<double> getFMat_Concordance
        ( vector2D<double> & mPolorConAndDiscSet,vector1D<double> & weights);

    double getLevel(vector2D<double> & mat);

    vector3D<int> getDiscordanceTabularMatrixFromConAndDiscSet
        (vector2D<double> & conAndDiscSet);

    vector2D<double> getGMat_Discordance(vector3D<double> & multipliedMatrix ,
                                         vector3D<int> & tabularMatrix);

    vector2D<int> getHLmatrix(vector2D<double> & matrix , const double & barValue,
                              const char & matType);

    vector2D<bool> & calculateMmatrix(vector2D<int> & Hmat,vector2D<int> & Lmat);
    void calculateRank(vector2D<int> &H,
                          vector2D<int> &L,
                          vector2D<bool> &M,
                          vector2D<double> &F,
                          vector2D<double> &G);

    const vector2D<QString> exampleModelData = {
        {{"0.5,0.4,0.55"},{"0.4,0.5,0.5"},{"0.6,0.65,0.7"},{"0.35,0.5,0.44"}},
        {{"0.7,0.85,0.75"},{"0.8,0.95,0.9"},{"0.5,0.8,0.9"},{"0.9,0.95,0.8"}},
        {{"0.35,0.5,0.6"},{"0.75,0.7,0.65"},{"0.5,0.7,0.4"},{"0.64,0.5,0.6"}},
        {{"0.6,0.4,0.5"},{"0.35,0.6,0.4"},{"0.5,0.6,0.5"},{"0.7,0.6,0.4"}},
        {{"0.5,0.65,0.4"},{"0.64,0.32,0.6"},{"0.5,0.7,0.6"},{"0.5,0.7,0.5"}}
    };

    void writeInputData();
    double round(const double & value){
        return QString::number(value,'f',4).toDouble();
    }

    void elideString(QString & value, int maxSize);
    QString getAlternativeName(int index);
    QString getCriteiraName(int index);
    QTemporaryFile stepsTempFile;
    QTextStream stepsFileStream;
    bool _hasSteps = false;
    bool _saveSteps = false;
};

#endif // ELECTRE1METHOD_H

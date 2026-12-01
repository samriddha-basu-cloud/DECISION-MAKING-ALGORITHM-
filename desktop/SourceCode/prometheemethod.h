#ifndef PROMETHEEMETHOD_H
#define PROMETHEEMETHOD_H

#include <QObject>
#include<macro.h>
#include<tablelistmodel.h>
#include<pffunctions.h>
#include<mainwindow.h>
#include<typedef.h>
#include<tableWriter.h>
#include<QTemporaryFile>

class PrometheeMethod : public QObject
{
    Q_OBJECT
    DECLARE_POINTER_PROPERTY( TableListModel,dataModel,DataModel);
public:
    explicit PrometheeMethod(QObject *parent = nullptr);
    ~PrometheeMethod();
    Q_INVOKABLE QString calculate(int alternative, int criteria,int subgroup,int dm,QString weigths,bool resultOnly,bool singlePf=true,QString multiplePfs=QString());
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
    //D.M.  , alternative , criteria , subGroup
    int _alternatives= 0; // input
    int _criteria=0; // input
    int _subGroup=0; // input
    int _decisionMaker=0; // input
    QString _weightData; // input
    bool _singlePf=true; // input
    QString _multiplePfs; // input
    vector4D<double> decisionMakers; // input
    vector1D<double> weights; // input
    std::multimap<double,int> netFlowMap;  // caculated
    vector1D<PFunction*> pFunctionList; // caculated
    MainWindow * fdgLayoutWindow;

    void elideString(QString & value, int maxSize);
    QString getAlternativeName(int index);
    QString getCriteiraName(int index);
    QTemporaryFile stepsTempFile;
    QTextStream stepsFileStream;
    bool _hasSteps = false;
    bool _saveSteps = false;

    void computePromethe();
    QString getRank();
    bool verifyWeights();
    bool verifyPfunctions();
    bool verifyDecisionMakerTable();
    bool getSubgroup(const QString & subGroupString,vector1D<double> & resuls);
    bool getDecisionMakerFromDataModel( vector4D<double> & decisonMaker);
    void writeStep(const QString &data,bool para=false);
    void writeInputData();

    void calculateArgreegates(vector4D<double> & decisionMaker,vector3D<double> & result);
    void calculateScore( vector3D<double> & aggreates,vector2D<double> & result);
    void calculateDeviation(vector2D<double> & score,vector2D<double> & result);
    void deviationToPfDeviation(vector2D<double> & deviation);
    void calculateMultiCriteriaPfIndex(vector2D<double> & pfDeviation,vector2D<double> & result);
    void calculateOutrankingAndNetflow(vector2D<double> & multiCriteriaPrefIndex, std::multimap<double,int>  &ranking);


    const vector3D<QString>  exampleModelData = {
        {
            {{ "0.40, 0.37, 0.50" },{ "0.64, 0.32, 0.50" },{ "0.40, 0.60, 0.55" },{ "0.43, 0.35, 0.50" },{ "0.57, 0.65, 0.60" },{ "0.60, 0.47, 0.50"}},
            {{ "0.55, 0.60, 0.45" },{ "0.75, 0.80, 0.65" },{ "0.40, 0.45, 0.50" },{ "0.50, 0.40, 0.45" },{ "0.70, 0.85, 0.73" },{ "0.80, 0.70, 0.65"}},
            {{ "0.40, 0.55, 0.60" },{ "0.50, 0.60, 0.57" },{ "0.60, 0.70, 0.45" },{ "0.60, 0.57, 0.63" },{ "0.45, 0.55, 0.67" },{ "0.40, 0.67, 0.80"}},
            {{ "0.60, 0.65, 0.50" },{ "0.35, 0.47, 0.60" },{ "0.57, 0.43, 0.50" },{ "0.40, 0.65, 0.50" },{ "0.60, 0.53, 0.47" },{ "0.80, 0.50, 0.53"}},
            {{ "0.50, 0.45, 0.50" },{ "0.70, 0.55, 0.50" },{ "0.45, 0.60, 0.50" },{ "0.55, 0.47, 0.63" },{ "0.50, 0.65, 0.43" },{ "0.57, 0.60, 0.55"}},
            {{ "0.70, 0.57, 0.63" },{ "0.50, 0.40, 0.60" },{ "0.63, 0.55, 0.47" },{ "0.53, 0.50, 0.65" },{ "0.70, 0.80, 0.75" },{ "0.47, 0.55, 0.60"}},
            {{ "0.50, 0.43, 0.60" },{ "0.65, 0.43, 0.70" },{ "0.70, 0.83, 0.45" },{ "0.47, 0.65, 0.70" },{ "0.65, 0.47, 0.55" },{ "0.40, 0.50, 0.53"}}
        },
        {
            {{"0.45, 0.50, 0.47" },{ "0.65, 0.57, 0.60" },{ "0.47, 0.40, 0.50" },{ "0.45, 0.57, 0.50" },{ "0.60, 0.57, 0.65" },{ "0.70, 0.53, 0.60"}},
            {{"0.57, 0.55, 0.60" },{ "0.70, 0.73, 0.80" },{ "0.35, 0.43, 0.40" },{ "0.40, 0.35, 0.60" },{ "0.70, 0.85, 0.60" },{ "0.75, 0.80, 0.60"}},
            {{"0.50, 0.47, 0.53" },{ "0.57, 0.60, 0.50" },{ "0.53, 0.34, 0.40" },{ "0.65, 0.50, 0.53" },{ "0.50, 0.43, 0.57" },{ "0.65, 0.57, 0.70"}},
            {{"0.60, 0.57, 0.65" },{ "0.63, 0.50, 0.65" },{ "0.60, 0.57, 0.50" },{ "0.45, 0.50, 0.57" },{ "0.57, 0.47, 0.50" },{ "0.57, 0.60, 0.47"}},
            {{"0.47, 0.65, 0.70" },{ "0.70, 0.67, 0.50" },{ "0.45, 0.57, 0.50" },{ "0.53, 0.40, 0.47" },{ "0.60, 0.53, 0.55" },{ "0.60, 0.53, 0.40"}},
            {{"0.65, 0.70, 0.60" },{ "0.75, 0.80, 0.50" },{ "0.50, 0.47, 0.43" },{ "0.55, 0.45, 0.50" },{ "0.40, 0.47, 0.50" },{ "0.45, 0.50, 0.60"}},
            {{"0.50, 0.60, 0.57" },{ "0.60, 0.55, 0.47" },{ "0.60, 0.65, 0.57" },{ "0.60, 0.63, 0.57" },{ "0.43, 0.57, 0.60" },{ "0.57, 0.53, 0.60"}}
        }
    };
};

#endif // PROMETHEEMETHOD_H

#ifndef TOPSISMETHOD_H
#define TOPSISMETHOD_H

#include <QObject>
#include<macro.h>
#include<tablelistmodel.h>
#include<pffunctions.h>
#include<typedef.h>
#include<QTemporaryFile>

typedef vector4D<double> vec4D;
class TopSisMethod : public QObject
{
    Q_OBJECT
    DECLARE_POINTER_PROPERTY( TableListModel,dataModel,DataModel);
public:
    explicit TopSisMethod(QObject *parent = nullptr);
    Q_INVOKABLE QString calculate(int alternative, int criteria,int subgroup,int dm,QString weigths,bool resultOnly);
    Q_INVOKABLE void setExampleDecisionMakerData();
//    Q_INVOKABLE void plotGraph();
    Q_INVOKABLE void clear();
    Q_INVOKABLE QString stepsFilePath();
    Q_INVOKABLE void saveStepsToFile(QString fileName);
    Q_INVOKABLE bool hasSteps(){ return _hasSteps; }


public slots:
    vector1D<double> getAlternativesResultList(){
        return currentAlternativeResultList;
    }
    vector1D<int> getAlternativesRankList(){
        return currentAlternativeRankList;
    }

signals:
    void errorOccured(QString errorString);
    void invalidDataInCell(int criteriaIndex,int alternativeIndex);

private:
    //D.M. , alternative , criteria , subGroup
    int _alternatives= 0; // input
    int _criteria=0; // input
    int _subGroup=0; // input
    int _decisionMaker=0; // input
    QString _weightData; // input
    vec4D decisionMakers; // input
    vector1D<double> weights; // input

    vector1D<double> currentAlternativeResultList;
    vector1D<int> currentAlternativeRankList;

    QString computeTopsis();
    bool verifyWeights();
    bool verifyDecisionMakerTable();
    bool getSubgroup(const QString & subGroupString,vector1D<double> & resuls);
    bool getDecisionMakerFromDataModel( vec4D & decisonMaker);
    void writeStep(const QString &data,bool para=false);
    void writeInputData();


    void multiplyDecisionMakerWithWeights
        (vector1D<double> & weights,
         vec4D & decisionMakers);
    void calculatePositiveAndNegativeIdealSolnMatrix
        (vec4D & weightMultipliedDecisionMakers,
         vec4D & positiveAndNegativeIdeapSolnMat);
    void calculatePositiveAndNegativeEuclideanDistance
        (vec4D & positiveAndNegativeIdeapSolnMat,
         vec4D & weightMultipliedDecisionMakers,
         vector2D<double> & positiveAndNegativeDistance);
    QString calculateRankAndResult(vector2D<double> & positiveAndNegativeDistance);


    void elideString(QString & value, int maxSize);
    QString getAlternativeName(int index);
    QString getCriteiraName(int index);
    QTemporaryFile stepsTempFile;
    QTextStream stepsFileStream;
    bool _hasSteps = false;
    bool _saveSteps = false;

    const vector3D<QString>  exampleModelData = {
        {
            {{"0.40,0.50"},{"0.30,0.60,0.70"},{"0.20,0.70"},{"0.30,0.70,0.80"}},
            {{"0.60,0.70"},{"0.30,0.70"},{"0.50,0.60"},{"0.40,0.60,0.80"}},
            {{"0.40"},{"0.40,0.50,0.80"},{"0.20,0.30,0.50"},{"0.60,0.80"}},
            {{"0.70,0.80"},{"0.60,0.80"},{"0.50"},{"0.70,0.80,0.90"}},
            {{"0.40,0.60"},{"0.55,0.70"},{"0.40,0.50,0.70"},{"0.75,0.80"}}
        },
        {
            {{" 0.30,0.70"},{"0.40,0.50,0.80"},{"0.60,0.80"},{"0.70,0.80"}},
            {{" 0.10,0.20,0.30"},{"0.50,0.60"},{"0.10,0.50"},{"0.60,0.80"}},
            {{" 0.10,0.15"},{"0.20,0.50"},{"0.40"},{"0.70,0.80,0.90"}},
            {{" 0.40,0.50"},{"0.65,0.70"},{"0.40,0.70"},{"0.70,0.80"}},
            {{" 0.45,0.50"},{"0.50,0.70"},{"0.10,0.20"},{"0.50,0.60,0.70"}}
        },
        {
            {{"0.40,0.60"},{"0.70,0.80"},{"0.30,0.50"},{"0.60,0.70,0.90"}},
            {{"0.30,0.40,0.60"},{"0.20"},{"0.40,0.70"},{"0.20,0.30,0.50"}},
            {{"0.30,0.50,0.70"},{"0.50,0.80"},{"0.60,0.90"},{"0.50,0.70"}},
            {{"0.20,0.50"},{"0.10,0.25"},{"0.60,0.80"},{"0.50,0.60,0.80"}},
            {{"0.60,0.80,0.90"},{"0.50,0.60"},{"0.70"},{"0.20,0.30,0.35"}}
        }
    };
};

#endif // TOPSISMETHOD_H

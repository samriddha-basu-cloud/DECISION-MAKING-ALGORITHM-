#include "topsismethod.h"
#include<QDebug>
#include <iostream>
#include<mainwindow.h>
#include<QFile>
#include<clipboard.h>
#include<tableWriter.h>

DEFINE_POINTER_PROPERTY( TableListModel,dataModel,DataModel,TopSisMethod);
TopSisMethod::TopSisMethod(QObject *parent)
    : QObject{parent},stepsFileStream(&stepsTempFile)
{
    _dataModel = new TableListModel(this);
    stepsTempFile.setFileTemplate("XXXXXX.html");
    stepsTempFile.setAutoRemove(true);
}

QString TopSisMethod::calculate(int alternative, int criteria, int subgroup, int dm, QString weigths,bool resultOnly)
{
    _saveSteps = !resultOnly;
    clear();
    _alternatives = alternative;
    _criteria  = criteria;
    _subGroup = subgroup;
    _decisionMaker = dm;
    _weightData = weigths;


    if(_alternatives>0 && _criteria>0 ){
        if(verifyWeights()){
            if(verifyDecisionMakerTable()){
                return computeTopsis();
            }
        }
    }
    return QString();
}

QString TopSisMethod::computeTopsis()
{
    if(_saveSteps){
        writeInputData();
        _hasSteps = true;
    }
    multiplyDecisionMakerWithWeights(weights,decisionMakers);
    vec4D  positiveAndNegativeIdeapSolnMat;
    calculatePositiveAndNegativeIdealSolnMatrix(decisionMakers,
                                                positiveAndNegativeIdeapSolnMat);
    vector2D<double>   positiveAndNegativeDistance;
    calculatePositiveAndNegativeEuclideanDistance(positiveAndNegativeIdeapSolnMat,
                                                  decisionMakers,positiveAndNegativeDistance);
    QString  result = calculateRankAndResult(positiveAndNegativeDistance);
    return result;
}

/**********************************************************  Helpers ************************************************************/


bool TopSisMethod::verifyWeights(){
    QStringList mWeights = _weightData.trimmed().split(",");
    if(mWeights.size()>_decisionMaker) mWeights.resize(_decisionMaker);
    if(mWeights.size()==_decisionMaker && !_weightData.isEmpty()){
        bool ok = false;
        weights = vector1D<double>(_decisionMaker,0);
        for(int w=0;w<_decisionMaker;w++){
            weights[w] = mWeights.at(w).trimmed().toDouble(&ok);
            if(!ok){
                errorOccured("Invalid weight data for criteria "+QString::number(w+1)+", should be floating point value");
                return false;
            }
            else{
                if( !(qFuzzyCompare(weights[w],0) || qFuzzyCompare(weights[w],1)) ){
                    if(weights[w] < 0 || weights[w] > 1){
                        errorOccured("Invalid weight data for criteria "+QString::number(w+1)+" ,should be in range of [0,1]");
                        return false;
                    }
                }
            }
        }
    }
    else{
        errorOccured("Insufficient Weight Data! ,Weights should have "+QString::number(_decisionMaker)+" value separated by comma.");
        return false;
    }
    return true;
}


bool TopSisMethod::verifyDecisionMakerTable()
{
    return getDecisionMakerFromDataModel(decisionMakers);
}

bool TopSisMethod::getSubgroup(const QString & subGroupString, vector1D<double> & result){

    QStringList subGroupData;
    if(_subGroup>1)subGroupData = subGroupString.trimmed().split(",");
    else subGroupData<<subGroupString;

    int diff = _subGroup - subGroupData.size();
    if(diff<0) {
        errorOccured("Invalid Data! ,Subgroup value should not exceed specified size");
        return false;
    }

    // fill assigned subgroup value
    //result = vector<double>(_subGroup,0);
    bool ok = false;
    for(int subGroup=0; subGroup<_subGroup; subGroup++ ){
        if(subGroupData.size()>subGroup){
            result.push_back(subGroupData.at(subGroup).trimmed().toDouble(&ok));
            if(!ok){
                errorOccured("Invalid Data! ,Subgroup value should be floating point value");
                return false;
            }
            else{
                if( !(qFuzzyCompare(result[subGroup],0) || qFuzzyCompare(result[subGroup],1)) ){
                    if(result[subGroup] < 0 || result[subGroup] > 1){
                        errorOccured("Invalid Data! ,Should be in range of [0,1]");
                        return false;
                    }
                }
            }
        }
        else break;
    }

    // replace zeros with max value in sub group
    if(diff!=0)
    {
        double max = *std::max_element(result.begin(), result.end());
        for(int r=0;r<diff;r++)
            result.push_back(max);
    }
    return true;
}

bool TopSisMethod::getDecisionMakerFromDataModel(vec4D &decisonMaker)
{
    decisonMaker = vec4D(_decisionMaker,
                         vector3D<double>(
                             _alternatives,vector2D<double>(
                                 _criteria,vector1D<double>(_subGroup,0))));

    const vector3D<QString> & modelData = _dataModel->getData();

    if(modelData.size() != _decisionMaker ){
        return false;
    }

    for(int dmTable = 0; dmTable<_decisionMaker; dmTable++){
        if(modelData[dmTable].size() != _alternatives){
            return false;
        }
        for(int alternative = 0; alternative<_alternatives; alternative++){
            if(modelData[dmTable][alternative].size() != _criteria){
                return false;
            }
            for(int criteria = 0; criteria<_criteria; criteria++){
                vector1D<double> subGroup;
                if(getSubgroup(modelData[dmTable][alternative][criteria],subGroup)){
                    decisonMaker[dmTable][alternative][criteria]= subGroup;
                }
                else{
                    emit invalidDataInCell(criteria,alternative);
                    return false;
                }
            }
        }
    }
    return true;
}


void TopSisMethod::writeInputData()
{
    TableWriter tableWriter(4,2,true,false);
    tableWriter.insertVheaderAt(0,"Alternative");
    tableWriter.insertVheaderAt(1,"Criteria");
    tableWriter.insertVheaderAt(2,"Subgroup");
    tableWriter.insertVheaderAt(3,"Decision maker");
    tableWriter.insertDataAt(0,0,_alternatives);
    tableWriter.insertDataAt(1,0,_criteria);
    tableWriter.insertDataAt(2,0,_subGroup);
    tableWriter.insertDataAt(3,0,_decisionMaker);
    writeStep(tableWriter.getTable());

    writeStep("Weights",true);
    tableWriter.resize(1,_subGroup,false,false);
    for(int subGroup=0;subGroup<_subGroup;subGroup++){
        tableWriter.insertDataAt(0,subGroup,weights.at(subGroup),4);
    }
    writeStep(tableWriter.getTable());

    for(int dm=0;dm<_decisionMaker; dm++){
        tableWriter.resize(_alternatives+1, _criteria+1,true,true);
        writeStep("Input decision matrix "+QString::number(dm+1),true);

        for(int criteria=0;criteria<_criteria;criteria++)
            tableWriter.insertHheaderAt(criteria,getCriteiraName(criteria));

        for(int alternative=0;alternative<_alternatives;alternative++)
            tableWriter.insertVheaderAt(alternative,getAlternativeName(alternative));

        for(int alternative=0;alternative<_alternatives;alternative++){
            for(int criteria=0;criteria<_criteria;criteria++){
                for(int subGroup=0;subGroup<_subGroup;subGroup++){
                    tableWriter.insertDataAt(alternative,criteria,decisionMakers[dm][alternative][criteria][subGroup],3);
                }
            }
        }
        writeStep(tableWriter.getTable());
    }
}

void TopSisMethod::multiplyDecisionMakerWithWeights(vector1D<double> &weights, vec4D &decisionMakers)
{
    for(int dm=0;dm<_decisionMaker; dm++){
        for(int alternative=0;alternative<_alternatives;alternative++){
            for(int criteria=0;criteria<_criteria;criteria++){
                for(int subGroup=0;subGroup<_subGroup;subGroup++){
                    decisionMakers[dm][alternative][criteria][subGroup] =
                        decisionMakers[dm][alternative][criteria][subGroup] * weights[dm];
                }
            }
        }
    }

    if(_saveSteps){

        writeStep("Step 1 : Weight multiplied decision matrix",true);
        for(int dm=0;dm<_decisionMaker; dm++){
            TableWriter tableWriter(_alternatives+1, _criteria+1,true,true);
            writeStep("Weight multiplied decision matrix "+QString::number(dm+1),true);
            for(int criteria=0;criteria<_criteria;criteria++)
                tableWriter.insertHheaderAt(criteria,getCriteiraName(criteria));

            for(int alternative=0;alternative<_alternatives;alternative++)
                tableWriter.insertVheaderAt(alternative,getAlternativeName(alternative));

            for(int alternative=0;alternative<_alternatives;alternative++){
                for(int criteria=0;criteria<_criteria;criteria++){
                    for(int subGroup=0;subGroup<_subGroup;subGroup++){
                        tableWriter.insertDataAt(alternative,criteria,decisionMakers[dm][alternative][criteria][subGroup],3);
                    }
                }
            }
            writeStep(tableWriter.getTable());
        }
    }
}

void TopSisMethod::calculatePositiveAndNegativeIdealSolnMatrix
    (vec4D &weightMultipliedDecisionMakers,
     vec4D &positiveAndNegativeIdeapSolnMat)
{
    // first +ve second -ve
    positiveAndNegativeIdeapSolnMat = vec4D (2,vector3D<double>(_decisionMaker,
                                                                vector2D<double>(_criteria,vector1D<double>(_subGroup,0))));
    for(int dm=0;dm<_decisionMaker;dm++)
    {
        auto & currentVariable = weightMultipliedDecisionMakers[dm];
        for(int criteria = 0;criteria<_criteria;criteria++)
        {
            for(int subGroup=0;subGroup<_subGroup;subGroup++)
            {
                QVector<double> v;
                for(int a=0;a<_alternatives;a++)
                    v.append(currentVariable.at(a).at(criteria).at(subGroup));

                double max = *std::max_element(v.begin(), v.end());
                double min = *std::min_element(v.begin(), v.end());
                positiveAndNegativeIdeapSolnMat[0][dm][criteria][subGroup]= max;
                positiveAndNegativeIdeapSolnMat[1][dm][criteria][subGroup]= min;
            }
        }
    }

    if(_saveSteps){
        TableWriter pTable(_subGroup, _criteria,false,false);
        TableWriter nTable(_subGroup, _criteria,false,false);

        for(int v=0;v<_decisionMaker;v++)
            for(int t=0;t<_criteria;t++)
                for(int x=0;x<_subGroup;x++){
                    pTable.insertDataAt(v,t,positiveAndNegativeIdeapSolnMat[0].at(v).at(t).at(x),4);
                    nTable.insertDataAt(v,t,positiveAndNegativeIdeapSolnMat[1].at(v).at(t).at(x),4);
                }
        writeStep("Step 2 : Positive ideal solution mHPIS",true);
        writeStep(pTable.getTable());
        writeStep("Step 3 : Negative ideal solution mHNIS\n",true);
        writeStep(nTable.getTable());
    }
}

void TopSisMethod::calculatePositiveAndNegativeEuclideanDistance
    (vec4D & positiveAndNegativeIdeapSolnMat,
     vec4D & weightMultipliedDecisionMakers,
     vector2D<double> & positiveAndNegativeDistance)
{
    //Euclidean Distance
    positiveAndNegativeDistance =  vector2D<double>(2,vector1D<double>(_alternatives,0));
    for(int a=0;a<_alternatives;a++)
    {
        double sumPositive=0;
        double sumNegative=0;
        for(int v=0;v<_decisionMaker;v++)
        {
            auto & currentVariable = weightMultipliedDecisionMakers.at(v);

            for(int c=0;c<_criteria;c++)
            {
                for(int p=0;p<_subGroup;p++)
                {
                    double diffPositive = currentVariable.at(a).at(c).at(p)-positiveAndNegativeIdeapSolnMat[0].at(v).at(c).at(p);
                    diffPositive*=diffPositive;
                    sumPositive+=diffPositive;

                    double diffNegative = currentVariable.at(a).at(c).at(p)-positiveAndNegativeIdeapSolnMat[1].at(v).at(c).at(p);
                    diffNegative*=diffNegative;
                    sumNegative+=diffNegative;
                }
            }
        }
        sumPositive = sqrt(sumPositive/(_subGroup*_criteria));
        sumNegative = sqrt(sumNegative/(_subGroup*_criteria));
        positiveAndNegativeDistance[0][a]= (sumPositive);
        positiveAndNegativeDistance[1][a] = (sumNegative);
    }

    if(_saveSteps){
        writeStep("Step 4 : Distances of alternatives from mHPIS and mHNIS",true);
        TableWriter tableWriter(_alternatives+1, 3,true,true);
        tableWriter.insertHheaderAt(0,"mHPIS");
        tableWriter.insertHheaderAt(1,"mHNIS");
        for(int a=0;a<_alternatives;a++){
            tableWriter.insertVheaderAt(a,getAlternativeName(a));
            tableWriter.insertDataAt(a,0,positiveAndNegativeDistance[0].at(a),3);
            tableWriter.insertDataAt(a,1,positiveAndNegativeDistance[1].at(a),3);
        }
        writeStep(tableWriter.getTable());
    }
}

QString TopSisMethod::calculateRankAndResult(vector2D<double> &positiveAndNegativeDistance)
{
    currentAlternativeResultList.clear();
    currentAlternativeRankList.clear();

    //closeness coefficient (E) of each alternative
    std::multimap<double,int> closenessCofficient;
    for(int a=0;a<_alternatives;a++)
    {
        double divideBy = (positiveAndNegativeDistance[1].at(a)+positiveAndNegativeDistance[0].at(a));
        if(qFuzzyCompare(divideBy,0)){
            errorOccured("All values should not be zero.");
            return QString("");
        }
        double e = positiveAndNegativeDistance[1].at(a)/divideBy;
        closenessCofficient.insert(std::pair<double,int>(e,a+1));
        currentAlternativeResultList.push_back(e);
    }
    // Rank
    QString resultData;
    resultData.append("Ranking\n");
    int rankIndex =0;
    currentAlternativeRankList = vector1D<int>(_alternatives,0);
    for(auto it=closenessCofficient.rbegin(); it!=closenessCofficient.rend(); it++){
        rankIndex++;
        resultData.append(QString::number(rankIndex)+". "+_dataModel->headerData(it->second-1,Qt::Vertical).toString()+" ("+QString::number(it->first)+")\n");
        currentAlternativeRankList[it->second-1]=rankIndex;
    }

    if(_saveSteps){
        TableWriter rankTable(_alternatives+1,3,true,true);
        writeStep("Step 6 : Ranking",true);
        rankIndex =0;
        rankTable.insertTopLeft("Rank");
        rankTable.insertHheaderAt(0,"Alternative");
        rankTable.insertHheaderAt(1,"Score");
        for (auto it = closenessCofficient.rbegin(); it != closenessCofficient.rend(); ++it) {
            rankTable.insertVheaderAt(rankIndex,rankIndex+1);
            rankTable.insertDataAt(rankIndex,0,getAlternativeName(it->second-1));
            rankTable.insertDataAt(rankIndex,1,it->first,3);
            rankIndex++;
        }
        writeStep(rankTable.getTable());
    }

    return resultData;
}

void TopSisMethod::clear()
{
    currentAlternativeRankList.clear();
    currentAlternativeResultList.clear();
    _hasSteps = false;

    if(_saveSteps){
        stepsTempFile.open();
        stepsTempFile.resize(0);
        stepsFileStream.seek(0);
        stepsTempFile.write(R"(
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
    body {
    background-color: black;
    }
</style>
)");

    }
}

QString TopSisMethod::stepsFilePath()
{
    stepsTempFile.close();
    QString fileName = stepsTempFile.fileName();
    qDebug()<<" fileName Before "<<fileName;
#ifdef Q_OS_WIN
    fileName =fileName.prepend("file:///");
#else
    fileName =fileName.prepend("file://");
#endif
    qDebug()<<" fileName After "<<fileName;
    return fileName;
}

void TopSisMethod::writeStep(const QString &data, bool para)
{
    if(para)stepsFileStream<<"<br><p>"+data+"</p>";
    else stepsFileStream<<data;
}

void TopSisMethod::setExampleDecisionMakerData()
{
    _dataModel->setData(exampleModelData);
}

QString TopSisMethod::getAlternativeName(int index)
{
    QString alternative = _dataModel->headerData(index,Qt::Vertical).toString();
    elideString(alternative,Clipboard::AlternativeTextWidth);
    return alternative;
}

QString TopSisMethod::getCriteiraName(int index)
{
    QString criteira = _dataModel->headerData(index,Qt::Horizontal).toString();
    elideString(criteira,Clipboard::critieraTextWidth);
    return criteira;
}

void TopSisMethod::elideString(QString & value,int maxSize){
    value = Clipboard::qmlFontMetrics.elidedText(value, Qt::ElideMiddle, maxSize);
}

void TopSisMethod::saveStepsToFile(QString fileName)
{
#ifdef Q_OS_WIN
    fileName =fileName.remove("file:///");
#else
    fileName =fileName.remove("file://");
#endif
    if(!stepsTempFile.copy(fileName)){
        QFile::remove(fileName);
        stepsTempFile.copy(fileName);
    }
}







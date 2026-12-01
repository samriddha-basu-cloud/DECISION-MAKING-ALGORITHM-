#include "prometheemethod.h"
#include<QDebug>
#include <iostream>
#include<mainwindow.h>
#include<QFile>
#include<clipboard.h>

DEFINE_POINTER_PROPERTY( TableListModel,dataModel,DataModel,PrometheeMethod);
PrometheeMethod::PrometheeMethod(QObject *parent)
    : QObject{parent},_singlePf(true),stepsFileStream(&stepsTempFile)
{
    _dataModel = new TableListModel(this);
    fdgLayoutWindow = new MainWindow();
    fdgLayoutWindow->setWindowModality(Qt::WindowModality::ApplicationModal);
    fdgLayoutWindow->setGeometry(0,0,800,600);
    fdgLayoutWindow->move(fdgLayoutWindow->screen()->geometry().center() - fdgLayoutWindow->frameGeometry().center());
    fdgLayoutWindow->setWindowFlag(Qt::WindowFullscreenButtonHint,false);
    fdgLayoutWindow->setWindowFlag(Qt::CustomizeWindowHint, true);
    stepsTempFile.setFileTemplate("XXXXXX.html");
    stepsTempFile.setAutoRemove(true);
}

PrometheeMethod::~PrometheeMethod()
{
    delete fdgLayoutWindow;
    qDeleteAll(pFunctionList);
}

QString PrometheeMethod::calculate(int alternative, int criteria, int subgroup, int dm, QString weigths,bool resultOnly,bool singlePf, QString multiplePfs)
{

    _saveSteps = !resultOnly;
    clear();
    _alternatives = alternative;
    _criteria  = criteria;
    _subGroup = subgroup;
    _decisionMaker = dm;
    _weightData = weigths;
    _singlePf = singlePf;
    _multiplePfs = multiplePfs;

    if(_alternatives>0 && _criteria>0){
        if(verifyWeights()){
            if(verifyPfunctions()){
                if(verifyDecisionMakerTable()){
                    computePromethe();
                    return getRank();
                }
            }
        }
    }

    return QString();
}

void PrometheeMethod::calculateArgreegates(vector4D<double> & decisionMakers, vector3D<double> & result){
    if(!_saveSteps){
        result = vector3D<double>(_criteria,vector2D<double>(_alternatives,vector1D<double>(_subGroup,0)));
        for(int criteria = 0; criteria<_criteria; criteria++){
            for(int alt = 0; alt<_alternatives; alt++){
                for(int subg=0;subg<_subGroup;subg++){
                    double & currentItem  =  result[criteria][alt][subg];
                    for(int dm = 0; dm<_decisionMaker; dm++)
                        currentItem += decisionMakers[dm][alt][criteria][subg];
                    currentItem= currentItem/2;
                }
            }
        }
    }
    else{
        result = vector3D<double>(_criteria,vector2D<double>(_alternatives,vector1D<double>(_subGroup,0)));
        writeStep("Aggregate",true);

        TableWriter tableWriter(_alternatives+1, _criteria+1,true,true);
        for(int criteria=0;criteria<_criteria;criteria++)
            tableWriter.insertHheaderAt(criteria,getCriteiraName(criteria));

        for(int alternative=0;alternative<_alternatives;alternative++)
            tableWriter.insertVheaderAt(alternative,getAlternativeName(alternative));

        for(int criteria = 0; criteria<_criteria; criteria++){
            for(int alt = 0; alt<_alternatives; alt++){
                for(int subg=0;subg<_subGroup;subg++){
                    double & currentItem  =  result[criteria][alt][subg];
                    for(int dm = 0; dm<_decisionMaker; dm++)
                        currentItem += decisionMakers[dm][alt][criteria][subg];
                    currentItem= currentItem/2;
                    tableWriter.insertDataAt(alt,criteria,result[criteria][alt][subg],3);

                }
            }
        }
        writeStep(tableWriter.getTable());

    }
}

void PrometheeMethod::calculateScore(vector3D<double> & aggreates, vector2D<double> & result){
    result= vector2D<double>(_alternatives,vector1D<double>(_criteria,0));
    if(!_saveSteps){
        for(int criteria = 0;criteria<_criteria; criteria++){
            for(int alternative=0; alternative<_alternatives; alternative++){
                for(int subGroup=0;subGroup<_subGroup;subGroup++)
                    result[alternative][criteria] += aggreates[criteria][alternative][subGroup];
                result[alternative][criteria] = result[alternative][criteria] /_subGroup;
            }
        }
    }
    else{
        writeStep("Score",true);

        TableWriter tableWriter(_alternatives+1,_criteria+1,true,true);
        for(int criteria=0;criteria<_criteria;criteria++)
            tableWriter.insertHheaderAt(criteria,getCriteiraName(criteria));

        for(int alternative=0;alternative<_alternatives;alternative++)
            tableWriter.insertVheaderAt(alternative,getAlternativeName(alternative));

        for(int alternative=0; alternative<_alternatives; alternative++){
            for(int criteria = 0;criteria<_criteria; criteria++){
                for(int subGroup=0;subGroup<_subGroup;subGroup++)
                    result[alternative][criteria] += aggreates[criteria][alternative][subGroup];
                result[alternative][criteria] = result[alternative][criteria] /_subGroup;
                tableWriter.insertDataAt(alternative,criteria,result[alternative][criteria],3);
            }
        }
        writeStep(tableWriter.getTable());

    }
}

void PrometheeMethod::calculateDeviation(vector2D<double> & score, vector2D<double> & result){
    result = vector2D<double>(_alternatives*(_alternatives-1),vector1D<double>(_criteria,0));
    int currentFillIndex = 0;
    if(!_saveSteps){
        for(int forAlternative=0;forAlternative<_alternatives; forAlternative++){
            for(int alternative=0;alternative<_alternatives; alternative++){
                if(alternative==forAlternative)continue;
                else{
                    for(int criteria = 0; criteria<_criteria; criteria++){
                        result[currentFillIndex][criteria] = score[forAlternative][criteria] - score[alternative][criteria];
                    }
                    currentFillIndex++;
                }
            }
        }
    }
    else{
        writeStep("Deviation",true);
        currentFillIndex = 0;

        TableWriter tableWriter(_alternatives*(_alternatives-1)+1,_criteria+1,true,true);
        tableWriter.insertTopLeft("Pair");
        for(int criteria=0;criteria<_criteria;criteria++)
            tableWriter.insertHheaderAt(criteria,getCriteiraName(criteria));

        for(int forAlternative=0;forAlternative<_alternatives; forAlternative++){
            for(int alternative=0;alternative<_alternatives; alternative++){
                if(alternative==forAlternative)continue;
                else{
                    QString pair = "("+QString::number(forAlternative+1)+","+QString::number(alternative+1)+")";
                    tableWriter.insertVheaderAt(currentFillIndex,pair);
                    for(int criteria = 0; criteria<_criteria; criteria++){
                        result[currentFillIndex][criteria] = score[forAlternative][criteria] - score[alternative][criteria];
                        tableWriter.insertDataAt(currentFillIndex,criteria,result[currentFillIndex][criteria],3);
                    }
                    currentFillIndex++;
                }
            }
        }

        writeStep(tableWriter.getTable());

    }
}

void PrometheeMethod::deviationToPfDeviation(vector2D<double> & deviation){
    if(_singlePf){
        for(int criteria =0; criteria<_criteria;criteria++){
            for(int index =0;index<_alternatives*(_alternatives-1); index++){
                pFunctionList[0]->apply(deviation[index][criteria]);
            };
        }
    }
    else{
        for(int criteria =0; criteria<_criteria;criteria++){
            for(int index =0;index<_alternatives*(_alternatives-1); index++){
                pFunctionList[criteria]->apply(deviation[index][criteria]);
            };
        }
    }

    if(_saveSteps){
        writeStep("Generalized Deviation",true);
        int currentFillIndex = 0;

        TableWriter tableWriter(_alternatives*(_alternatives-1)+1,_criteria+1,true,true);
        tableWriter.insertTopLeft("Pair");
        for(int criteria=0;criteria<_criteria;criteria++)
            tableWriter.insertHheaderAt(criteria,getCriteiraName(criteria));

        for(int forAlternative=0;forAlternative<_alternatives; forAlternative++){
            for(int alternative=0;alternative<_alternatives; alternative++){
                if(alternative==forAlternative)continue;
                else{
                    QString pair = "("+QString::number(forAlternative+1)+","+QString::number(alternative+1)+")";
                    tableWriter.insertVheaderAt(currentFillIndex,pair);
                    for(int criteria = 0; criteria<_criteria; criteria++){
                        tableWriter.insertDataAt(currentFillIndex,criteria,deviation[currentFillIndex][criteria],3);
                    }
                    currentFillIndex++;
                }
            }
        }

        writeStep(tableWriter.getTable());
    }
}

void PrometheeMethod::calculateMultiCriteriaPfIndex(vector2D<double> & pfDeviation, vector2D<double> & result){
    result = vector2D<double>(_alternatives,vector1D<double>(_alternatives,0));
    int index = 0;
    for(int consideredAlternative =0;consideredAlternative<_alternatives; consideredAlternative++){
        for(int otherAlternative =0;otherAlternative<_alternatives; otherAlternative++){
            if(consideredAlternative!=otherAlternative){
                for(int criteria = 0 ; criteria<_criteria; criteria++){
                    result[consideredAlternative][otherAlternative] += pfDeviation[index][criteria]*weights[criteria];
                }
                index++;
            }
        }
    }

    if(_saveSteps){
        writeStep("Multi-criteria preference index",true);

        TableWriter tableWriter(_alternatives+1,_criteria+1,true,true);
        for(int criteria=0;criteria<_criteria;criteria++)
            tableWriter.insertHheaderAt(criteria,getCriteiraName(criteria));

        for(int alternative=0;alternative<_alternatives;alternative++)
            tableWriter.insertVheaderAt(alternative,getAlternativeName(alternative));

        for(int alternative=0; alternative<_alternatives; alternative++){
            for(int criteria = 0;criteria<_criteria; criteria++){
                tableWriter.insertDataAt(alternative,criteria,result[alternative][criteria] ,3);
            }
        }

        writeStep(tableWriter.getTable());

    }
}

void PrometheeMethod::calculateOutrankingAndNetflow(vector2D<double> & multiCriteriaPrefIndex, std::multimap<double,int>  &ranking){
    ranking.clear();
    double positive ,negative;

    if(!_saveSteps){

        for(int consideredAlternative =0;consideredAlternative<_alternatives; consideredAlternative++){
            positive = negative = 0;
            for(int otherAlternative =0;otherAlternative<_alternatives; otherAlternative++){
                positive += multiCriteriaPrefIndex[consideredAlternative][otherAlternative];
                negative += multiCriteriaPrefIndex[otherAlternative][consideredAlternative];
            }
            ranking.insert(std::pair<double,int>(positive/(_alternatives-1) -  negative/(_alternatives-1),consideredAlternative));
        }
    }
    else{
        writeStep("Positive and negative outranking flows",true);

        TableWriter tableWriter(_alternatives+1,3,true,true);
        tableWriter.insertHheaderAt(0,"Positive");
        tableWriter.insertHheaderAt(1,"Negative");
        for(int alternative=0;alternative<_alternatives;alternative++){
            tableWriter.insertVheaderAt(alternative,getAlternativeName(alternative));
        }

        for(int consideredAlternative =0;consideredAlternative<_alternatives; consideredAlternative++){
            positive = negative = 0;
            for(int otherAlternative =0;otherAlternative<_alternatives; otherAlternative++){
                positive += multiCriteriaPrefIndex[consideredAlternative][otherAlternative];
                negative += multiCriteriaPrefIndex[otherAlternative][consideredAlternative];
            }
            QString alternativeName = getAlternativeName(consideredAlternative);
            tableWriter.insertDataAt(consideredAlternative,0,positive,3);
            tableWriter.insertDataAt(consideredAlternative,1,negative,3);
            double rankScore = positive/(_alternatives-1) -  negative/(_alternatives-1);

            ranking.insert(std::pair<double,int>(rankScore,consideredAlternative));
        }
        writeStep(tableWriter.getTable());

        TableWriter rankTable(_alternatives+1,3,true,true);
        writeStep("Ranking",true);
        int rankIndex =0;
        rankTable.insertTopLeft("Rank");
        rankTable.insertHheaderAt(0,"Alternative");
        rankTable.insertHheaderAt(1,"Score");

        for (auto it = netFlowMap.rbegin(); it != netFlowMap.rend(); ++it) {
            rankTable.insertVheaderAt(rankIndex,rankIndex+1);
            rankTable.insertDataAt(rankIndex,0,getAlternativeName(it->second));
            rankTable.insertDataAt(rankIndex,1,it->first,3);

            rankIndex++;
        }
        writeStep(rankTable.getTable());
    }
}

void PrometheeMethod::computePromethe()
{
    if(_saveSteps){
        writeInputData();
        _hasSteps = true;
    }
    // calcualte aggregate
    vector3D<double> maggregates;
    calculateArgreegates(decisionMakers,maggregates);
    // no need of decisionMakers , free memory
    //decisionMakers.clear();

    // calculate Score
    vector2D<double> mScore;
    calculateScore(maggregates,mScore);
    maggregates.clear();

    // calculate deviation
    vector2D<double> mDeviation;
    calculateDeviation(mScore,mDeviation);
    mScore.clear();

    // calculatePfDeviation ( apply preference function )
    deviationToPfDeviation(mDeviation);

    // calculateMultiCriteriaPreferenceIndex
    vector2D<double> mMultiCriteriaPrefIndex;
    calculateMultiCriteriaPfIndex(mDeviation,mMultiCriteriaPrefIndex);
    mDeviation.clear();

    // calculateOutrankingAndNetflow
    calculateOutrankingAndNetflow(mMultiCriteriaPrefIndex,netFlowMap);
}

/**********************************************************  Helpers ************************************************************/


void PrometheeMethod::writeInputData()
{
    TableWriter tableWriter1(4,2,true,false);
    tableWriter1.insertVheaderAt(0,"Alternative");
    tableWriter1.insertVheaderAt(1,"Criteria");
    tableWriter1.insertVheaderAt(2,"Subgroup");
    tableWriter1.insertVheaderAt(3,"Decision maker");
    tableWriter1.insertDataAt(0,0,_alternatives);
    tableWriter1.insertDataAt(1,0,_criteria);
    tableWriter1.insertDataAt(2,0,_subGroup);
    tableWriter1.insertDataAt(3,0,_decisionMaker);
    writeStep(tableWriter1.getTable());


    writeStep("Weights",true);
    TableWriter tableWriter2(1,_criteria,false,false);
    for(int criteria=0;criteria<_criteria;criteria++){
        tableWriter2.insertDataAt(0,criteria,weights.at(criteria),4);
    }
    writeStep(tableWriter2.getTable());

    for(int dm=0;dm<_decisionMaker; dm++){
        TableWriter tableWriter(_alternatives+1, _criteria+1,true,true);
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

bool PrometheeMethod::verifyWeights(){
    QStringList mWeights = _weightData.trimmed().split(",");
    if(mWeights.size()>_criteria) mWeights.resize(_criteria);
    if(mWeights.size()==_criteria && !_weightData.isEmpty()){
        bool ok = false;
        weights = vector1D<double>(_criteria,0);
        for(int w=0;w<_criteria;w++){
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
        errorOccured("Insufficient Weight Data! ,Weights should have "+QString::number(_criteria)+" value separated by comma.");
        return false;
    }
    return true;
}

bool PrometheeMethod::verifyPfunctions(){
    QStringList mFunctions = _multiplePfs.trimmed().split(",,");
    if(_singlePf){
        if(mFunctions.size()==1){
            bool ok = false;
            qDeleteAll(pFunctionList);
            pFunctionList = vector1D<PFunction*>(1);
            PFunction* function =PFunction::parse(mFunctions.at(0),&ok);
            if(ok) pFunctionList[0]=function;
            else {
                errorOccured("Invalid function syntax! '"+mFunctions.at(0).trimmed()+"'");
                return false;
            }
        }else{
            errorOccured("Invalid function data! ,need only one function.");
            return false;
        }
    }
    else{
        if(mFunctions.size()>_criteria) mFunctions.resize(_criteria);
        if(mFunctions.size()==_criteria){
            bool ok = false;
            qDeleteAll(pFunctionList);
            pFunctionList = vector1D<PFunction*>(_criteria);
            for(int index=0;index<_criteria;index++){
                PFunction* function =PFunction::parse(mFunctions.at(index),&ok);
                if(ok)pFunctionList[index]=function;
                else {
                    errorOccured("Invalid function syntax for criteria "+QString::number(index+1)+",'"+mFunctions.at(index).trimmed()+"'");
                    return false;
                }
            }
        }else{
            errorOccured("Invalid function data!, specify function for every criteria separated by double comma.");
            return false;
        }
    }

    return true;
}

bool PrometheeMethod::verifyDecisionMakerTable()
{
    return getDecisionMakerFromDataModel(decisionMakers);
}

bool PrometheeMethod::getSubgroup(const QString & subGroupString, vector1D<double> & resuls){
    QStringList subGroupData;
    if(_subGroup>1)
        subGroupData = subGroupString.trimmed().split(",");
    else subGroupData<<subGroupString;

    if(subGroupData.size()==_subGroup){
        resuls = vector1D<double>(_subGroup,0);
        bool ok = false;
        for(int subGroup=0; subGroup<_subGroup; subGroup++ ){
            resuls[subGroup] = subGroupData.at(subGroup).trimmed().toDouble(&ok);
            if(!ok){
                errorOccured("Invalid Data! ,Subgroup value "+QString::number(subGroup+1)+" should be floating point value");
                return false;
            }
            else{
                if( !(qFuzzyCompare(resuls[subGroup],0) || qFuzzyCompare(resuls[subGroup],1)) ){
                    if(resuls[subGroup] < 0 || resuls[subGroup] > 1){
                        errorOccured("Invalid Data! ,Should be in range of [0,1]");
                        return false;
                    }
                }
            }
        }
    }
    else{
        errorOccured("Insufficient Data! ,Each criteria should have "+QString::number(_subGroup)+" value separated by comma.");
        return false;
    }
    return true;
}

bool PrometheeMethod::getDecisionMakerFromDataModel(vector4D<double> &decisonMaker)
{
    decisonMaker = vector4D<double>(_decisionMaker,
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

QString PrometheeMethod::getRank()
{
    QString resultString;
    resultString.append("Ranking\n");
    int rankIndex =0;
    for (auto it = netFlowMap.rbegin(); it != netFlowMap.rend(); ++it) {
        rankIndex++;
        resultString.append(QString::number(rankIndex)+". "+_dataModel->headerData(it->second,Qt::Vertical).toString()+" ("+QString::number(it->first,'f',3)+")\n");
    }
    return resultString;
}

void PrometheeMethod::plotGraph()
{
    if(netFlowMap.empty()){
        errorOccured("No data found,try after calculate.");
        return;
    }

    if(_alternatives>100){
        errorOccured("Can't plot,too much alternatives.");
        return;
    }

    QList<QList<bool>> adjacentMatrix(_alternatives,QList<bool>(_alternatives,0));
    QStringList alternativeNames;
    for (auto it = netFlowMap.rbegin(); it != netFlowMap.rend(); ++it) {
        for (int altermative = 0; altermative < it->second; altermative++) {
            if(it->second==altermative) adjacentMatrix[it->second][altermative] = 0;
            else{
                adjacentMatrix[it->second][altermative] = false;
                adjacentMatrix[altermative][it->second] = true;
            }
        }
        alternativeNames.append(_dataModel->headerData(it->second,Qt::Vertical).toString());
    }

    fdgLayoutWindow->loadFromAdjacencyMatrix(adjacentMatrix,alternativeNames);
    fdgLayoutWindow->show();
    fdgLayoutWindow->fitInView();
}

void PrometheeMethod::clear()
{
    qDeleteAll(pFunctionList);
    pFunctionList.clear();
    netFlowMap.clear();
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

QString PrometheeMethod::stepsFilePath()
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

void PrometheeMethod::writeStep(const QString &data, bool para)
{
    if(para)stepsFileStream<<"<br><p>"+data+"</p>";
    else stepsFileStream<<data;
}

void PrometheeMethod::setExampleDecisionMakerData()
{
    _dataModel->setData(exampleModelData);
}

QString PrometheeMethod::getAlternativeName(int index)
{
    QString alternative = _dataModel->headerData(index,Qt::Vertical).toString();
    elideString(alternative,Clipboard::AlternativeTextWidth);
    return alternative;
}

QString PrometheeMethod::getCriteiraName(int index)
{
    QString criteira = _dataModel->headerData(index,Qt::Horizontal).toString();
    elideString(criteira,Clipboard::critieraTextWidth);
    return criteira;
}

void PrometheeMethod::elideString(QString & value,int maxSize){
    value = Clipboard::qmlFontMetrics.elidedText(value, Qt::ElideMiddle, maxSize);
}

void PrometheeMethod::saveStepsToFile(QString fileName)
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










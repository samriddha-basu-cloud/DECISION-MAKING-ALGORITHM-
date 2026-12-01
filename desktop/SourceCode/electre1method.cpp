#include "electre1method.h"
#include<QDebug>
#include <iostream>
#include<mainwindow.h>
#include<QFile>
#include<QScreen>
#include<clipboard.h>
#include<tableWriter.h>

DEFINE_POINTER_PROPERTY(TableModel,dataModel,DataModel,Electre1Method);
Electre1Method::Electre1Method(QObject *parent)
    : QObject{parent},stepsFileStream(&stepsTempFile)
{
    _dataModel = new TableModel(this);
    fdgLayoutWindow = new MainWindow();
    fdgLayoutWindow->setWindowModality(Qt::WindowModality::ApplicationModal);
    fdgLayoutWindow->setGeometry(0,0,800,600);
    fdgLayoutWindow->move(fdgLayoutWindow->screen()->geometry().center() - fdgLayoutWindow->frameGeometry().center());
    fdgLayoutWindow->setWindowFlag(Qt::WindowFullscreenButtonHint,false);
    fdgLayoutWindow->setWindowFlag(Qt::CustomizeWindowHint, true);
    stepsTempFile.setFileTemplate("XXXXXX.html");
    stepsTempFile.setAutoRemove(true);
}

Electre1Method::~Electre1Method()
{
    delete fdgLayoutWindow;
}

QString Electre1Method::calculate(int alternative, int criteria, int subgroup, QString weigths, bool resultOnly)
{
    _saveSteps = !resultOnly;
    clear();
    _alternatives = alternative;
    _criteria  = criteria;
    _subGroup = subgroup;
    _weightData = weigths;

    if(_alternatives>0 && _criteria>0){
        if(verifyWeights()){
            if(verifyDecisionMakerTable()){
                computeElectre();
                return getRank();
            }
        }
    }

    return QString();
}

void Electre1Method::writeInputData()
{
    TableWriter tableWriter1(3,2,true,false);
    tableWriter1.insertVheaderAt(0,"Alternative");
    tableWriter1.insertVheaderAt(1,"Criteria");
    tableWriter1.insertVheaderAt(2,"Subgroup");
    tableWriter1.insertDataAt(0,0,_alternatives);
    tableWriter1.insertDataAt(1,0,_criteria);
    tableWriter1.insertDataAt(2,0,_subGroup);
    writeStep(tableWriter1.getTable());

    writeStep("Weights",true);
    TableWriter tableWriter2(1,_criteria,false,false);
    for(int criteria=0;criteria<_criteria;criteria++){
        tableWriter2.insertDataAt(0,criteria,weights.at(criteria),4);
    }
    writeStep(tableWriter2.getTable());

    TableWriter tableWriter(_alternatives+1, _criteria+1,true,true);
    writeStep("Input decision matrix ",true);

    for(int criteria=0;criteria<_criteria;criteria++)
        tableWriter.insertHheaderAt(criteria,getCriteiraName(criteria));

    for(int alternative=0;alternative<_alternatives;alternative++)
        tableWriter.insertVheaderAt(alternative,getAlternativeName(alternative));

    for(int alternative=0;alternative<_alternatives;alternative++){
        for(int criteria=0;criteria<_criteria;criteria++){
            for(int subGroup=0;subGroup<_subGroup;subGroup++){
                tableWriter.insertDataAt(alternative,criteria,decisionMaker[alternative][criteria][subGroup],3);
            }
        }
    }
    writeStep(tableWriter.getTable());

}

void Electre1Method::computeElectre()
{
    //comman
    auto multipliedMat = getWeightMultipliedMatrix(weights,decisionMaker);
    auto conAndDiscSet = getMPolorConAndDiscSet(multipliedMat);

    //concordance
    auto tabularMat_concordance = getConcordanceTabularMatrixFromConAndDiscSet(conAndDiscSet);
    auto fmat = getFMat_Concordance(conAndDiscSet,weights);
    double fbar = getLevel(fmat);

    //discordance
    auto tabularMat_discordance = getDiscordanceTabularMatrixFromConAndDiscSet(conAndDiscSet);
    auto gmat = getGMat_Discordance(multipliedMat,tabularMat_discordance);
    double gbar = getLevel(gmat);

    //HLMat
    auto Hmat  = getHLmatrix(fmat,fbar,'H');
    auto Lmat   = getHLmatrix(gmat,gbar,'L');
    auto Mmat = calculateMmatrix(Hmat,Lmat);

    if(_saveSteps)
    {
        _hasSteps = true;
        writeInputData();
        TableWriter tableWriter(_alternatives+1, _criteria+1,true,true);
        writeStep("Weight multiplied matrix",true);

        for(int criteria=0;criteria<_criteria;criteria++)
            tableWriter.insertHheaderAt(criteria,getCriteiraName(criteria));

        for(int alternative=0;alternative<_alternatives;alternative++)
            tableWriter.insertVheaderAt(alternative,getAlternativeName(alternative));

        for(int alternative=0;alternative<_alternatives;alternative++){
            for(int criteria=0;criteria<_criteria;criteria++){
                for(int subGroup=0;subGroup<_subGroup;subGroup++){
                    tableWriter.insertDataAt(alternative,criteria,multipliedMat[alternative][criteria][subGroup],3);
                }
            }
        }
        writeStep(tableWriter.getTable());

        tableWriter.clearData();
        writeStep("Subgroup sum",true);
        for(int alternative=0;alternative<_alternatives;alternative++){
            for(int criteria=0;criteria<_criteria;criteria++){
                tableWriter.insertDataAt(alternative,criteria,conAndDiscSet[alternative][criteria],3);
            }
        }
        writeStep(tableWriter.getTable());


        tableWriter.resize(_alternatives+1,_alternatives+1,true,true);
        writeStep("Tabular Concordance Matrix",true);
        for(int alternative=0;alternative<_alternatives;alternative++){
            tableWriter.insertHheaderAt(alternative,getAlternativeName(alternative));
        }
        for(int a=0;a<_alternatives;a++)
        {
            tableWriter.insertVheaderAt(a,"F"+QString::number(a+1)+" j");
            for(int t=0;t<_alternatives;t++)
            {
                size_t tabsize = tabularMat_concordance.at(a).at(t).size();
                for(int x=0;x<_criteria;x++)
                {
                    if(tabsize>x)
                        tableWriter.insertDataAt(a,t,tabularMat_concordance.at(a).at(t).at(x));
                    else tableWriter.insertDataAt(a,t,"0");
                }
            }
        }
        writeStep(tableWriter.getTable());

        tableWriter.clearAll();
        writeStep("Tabular Discordance Matrix",true);
        for(int alternative=0;alternative<_alternatives;alternative++){
            tableWriter.insertHheaderAt(alternative,getAlternativeName(alternative));
        }

        for(int a=0;a<_alternatives;a++)
        {
            tableWriter.insertVheaderAt(a,"G"+QString::number(a+1)+" j");
            for(int t=0;t<_alternatives;t++)
            {
                size_t tabsize = tabularMat_discordance.at(a).at(t).size();
                for(int x=0;x<_criteria;x++)
                {
                    if(tabsize>x)
                        tableWriter.insertDataAt(a,t,tabularMat_discordance.at(a).at(t).at(x));
                    else tableWriter.insertDataAt(a,t,"0");
                }
            }
        }
        writeStep(tableWriter.getTable());

        writeStep("F Matrix",true);
        tableWriter.resize(_alternatives,_alternatives,false,false);
        for(int a=0;a<_alternatives;a++)
            for(int t=0;t<_alternatives;t++)
                tableWriter.insertDataAt(a,t,fmat.at(a).at(t));



        writeStep(tableWriter.getTable());
        writeStep("Concordance level is "+QString::number(fbar),true);
        writeStep("",true);


        tableWriter.clearAll();
        writeStep("G Matrix",true);
        for(int a=0;a<_alternatives;a++)
            for(int t=0;t<_alternatives;t++)
                tableWriter.insertDataAt(a,t,gmat.at(a).at(t));


        writeStep(tableWriter.getTable());
        writeStep("Discordance level is "+QString::number(gbar),true);
        writeStep("",true);

        tableWriter.clearAll();
        writeStep("H Matrix",true);
        for(int a=0;a<_alternatives;a++)
            for(int t=0;t<_alternatives;t++)
                tableWriter.insertDataAt(a,t,Hmat.at(a).at(t));


        writeStep(tableWriter.getTable());
        writeStep("",true);

        tableWriter.clearAll();
        writeStep("L Matrix",true);
        for(int a=0;a<_alternatives;a++)
            for(int t=0;t<_alternatives;t++)
                tableWriter.insertDataAt(a,t,Lmat.at(a).at(t));


        writeStep(tableWriter.getTable());
        writeStep("",true);

        tableWriter.clearAll();
        writeStep("M Matrix",true);
        for(int a=0;a<_alternatives;a++)
            for(int t=0;t<_alternatives;t++)
                tableWriter.insertDataAt(a,t,_mMat.at(a).at(t));


        writeStep(tableWriter.getTable());
    }

    calculateRank(Hmat,Lmat,Mmat,fmat,gmat);

}

/**********************************************************  Helpers ************************************************************/

bool Electre1Method::verifyWeights()
{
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

bool Electre1Method::verifyDecisionMakerTable()
{
    return getDecisionMakerFromDataModel(decisionMaker);
}

bool Electre1Method::getSubgroup(const QString &subGroupString, vector1D<double> &resuls)
{
    QStringList subGroupData;
    if(_subGroup>1)
        subGroupData = subGroupString.trimmed().split(",");
    else subGroupData<<subGroupString;

    if(subGroupData.size()==_subGroup){
        resuls = vector1D<double>(_subGroup,0);
        bool ok = false;
        for(int subGroup=0; subGroup<_subGroup; subGroup++ ){
            resuls[subGroup] = round(subGroupData.at(subGroup).trimmed().toDouble(&ok));
            if(!ok){
                errorOccured("Invalid Data! ,Subgroup value "+QString::number(subGroup+1)+" should be floating point value");
                return false;
            }
        }
    }
    else{
        errorOccured("Insufficient Data! ,Each criteria should have "+QString::number(_subGroup)+" value separated by comma.");
        return false;
    }
    return true;
}

bool Electre1Method::getDecisionMakerFromDataModel(vector3D<double> &decisonMaker)
{
    decisonMaker = vector3D<double>(_alternatives,vector2D<double>(
                                                       _criteria,vector1D<double>(_subGroup,0)));
    const vector2D<QString> & modelData = _dataModel->getData();
    if(modelData.size() != _alternatives ){
        return false;
    }

    for(int alternative = 0; alternative<_alternatives; alternative++){
        if(modelData[alternative].size() != _criteria){
            return false;
        }
        for(int criteria = 0; criteria<_criteria; criteria++){
            vector1D<double> subGroup;
            if(getSubgroup(modelData[alternative][criteria],subGroup)){
                decisonMaker[alternative][criteria]= subGroup;
            }
            else{
                emit invalidDataInCell(criteria,alternative);
                return false;
            }
        }
    }
    return true;
}


QString Electre1Method::getRank()
{
    QString resultString;
    resultString.append("Ranking\n");
    int rankIndex =0;
    for (auto it = _rankingMap.rbegin(); it != _rankingMap.rend(); ++it) {
        rankIndex++;
        resultString.append(QString::number(rankIndex)+". "+_dataModel->headerData(it->second,Qt::Vertical).toString()+" ("+QString::number(it->first,'f',3)+")\n");
    }
    if(_saveSteps){
        //writeStep("\n"+resultString);
    }
    return resultString;
}

void Electre1Method::plotGraph()
{
    if(_rankingMap.empty()){
        errorOccured("No data found,try after calculate.");
        return;
    }

    if(_alternatives>100){
        errorOccured("Can't plot,too much alternatives.");
        return;
    }

    QList<QList<bool>> adjacentMatrix(_alternatives,QList<bool>(_alternatives,0));
    QStringList alternativeNames;
    for (auto it = _rankingMap.rbegin(); it != _rankingMap.rend(); ++it) {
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

/************* Algo ***********/

vector3D<double> Electre1Method::getWeightMultipliedMatrix(vector1D<double> &weights, vector3D<double> &decisionMatrix)
{
    vector3D<double> multipliedmatrix = vector3D<double>
        (_alternatives,vector2D<double>(_criteria,vector1D<double>(_subGroup,0)));

    for(int a=0;a<_alternatives;a++)
        for(int t=0;t<_criteria;t++)
            for(int p=0;p<_subGroup;p++)
                multipliedmatrix[a][t][p] =
                    round(decisionMatrix.at(a).at(t).at(p)*weights.at(t));

    return multipliedmatrix;

}

vector2D<double> Electre1Method::getMPolorConAndDiscSet(vector3D<double> &multipliedMatrix)
{
    vector2D<double> conAndDiscSet  = vector2D<double>(_alternatives,vector1D<double>(_criteria,0.0f));
    //make concordance and discordance set
    for(int a=0;a<_alternatives;a++)
        for(int t=0;t<_criteria;t++)
            for(int p=0;p<_subGroup;p++)
                conAndDiscSet[a][t] = conAndDiscSet[a][t]+multipliedMatrix.at(a).at(t).at(p);
    return conAndDiscSet;
}

vector2D<double> Electre1Method::getFMat_Concordance(vector2D<double> &mPolorConAndDiscSet, vector1D<double> &weights)
{
    vector3D<int> vijMat(_alternatives,vector2D<int>(_alternatives,vector1D<int>()));
    vector2D<double> fmat = vector2D<double>(_alternatives,vector1D<double>(_alternatives,0));

    for(int i=0;i<_alternatives;i++)
    {
        for(int j=0;j<_alternatives;j++)
        {
            if(i==j) continue;
            fmat[i][j]=0;
            for(int t=0;t<_criteria;t++)
            {
                if( (mPolorConAndDiscSet.at(i).at(t)>mPolorConAndDiscSet.at(j).at(t))
                    || qFuzzyCompare(mPolorConAndDiscSet.at(i).at(t),mPolorConAndDiscSet.at(j).at(t)))
                {
                    fmat[i][j]=fmat[i][j]+weights.at(t);
                }
            }
            fmat[i][j] = round(fmat[i][j]);
        }
    }
    return fmat;
}

double Electre1Method::getLevel(vector2D<double> & mat)
{
    if(mat.size()<=1)return -1;
    size_t r=mat.size();
    size_t q=mat.at(0).size();
    double matSum=0;
    for(int i=0;i<r;i++)
        for(int j=0;j<q;j++)
            matSum= matSum+mat.at(i).at(j);
    return round((1.0/(r*(r-1)))*matSum);
}

vector3D<int> Electre1Method::getConcordanceTabularMatrixFromConAndDiscSet(vector2D<double> &conAndDiscSet)
{
    vector3D<int> tabularMat;
    for(int i=0;i<_alternatives;i++)
    {
        tabularMat.push_back(vector2D<int>());
        for(int j=0;j<_alternatives;j++)
        {
            tabularMat[i].push_back(vector1D<int>());
            if(i==j) continue;
            for(int t=0;t<_criteria;t++)
            {
                if( (conAndDiscSet.at(i).at(t)>conAndDiscSet.at(j).at(t))
                    || qFuzzyCompare(conAndDiscSet.at(i).at(t),conAndDiscSet.at(j).at(t)))
                {
                    //tabularMat[i][j][t] = (t+1);
                    tabularMat[i][j].push_back(t+1);
                }
            }
        }
    }
    return tabularMat;
}

vector3D<int> Electre1Method::getDiscordanceTabularMatrixFromConAndDiscSet(vector2D<double> &conAndDiscSet)
{
    vector3D<int> tabularMat;

    for(int i=0;i<_alternatives;i++)
    {
        tabularMat.push_back(vector2D<int>());
        for(int j=0;j<_alternatives;j++)
        {
            tabularMat[i].push_back(vector1D<int>());
            if(i==j) continue;
            for(int t=0;t<_criteria;t++)
            {
                if( (conAndDiscSet.at(i).at(t)<conAndDiscSet.at(j).at(t)))
                {
                    //tabularMat[i][j][t] = (t+1);
                    tabularMat[i][j].push_back(t+1);
                }
            }
        }
    }
    return tabularMat;
}

vector2D<double> Electre1Method::getGMat_Discordance(vector3D<double> &multipliedMatrix, vector3D<int> &tabularMatrix)
{
    vector2D<double>  GMat = vector2D<double>(_alternatives,vector1D<double>(_alternatives,0));

    for(int p=0;p<_alternatives;p++)
    {
        for(int q=0;q<_alternatives;q++)
        {
            if(p==q)
            {
                continue;
            }
            else
            {
                vector1D<double> MultipliedRowAbsSquaredDifference(_criteria,0);
                for(int i=0;i<_criteria;i++)
                {
                    double diff;
                    for(int j=0;j<_subGroup;j++)
                    {
                        diff = multipliedMatrix[p][i][j] - multipliedMatrix[q][i][j];
                        MultipliedRowAbsSquaredDifference[i]+=(diff*diff);
                    }
                }

                // find max for j
                double jmax=MultipliedRowAbsSquaredDifference[0];
                for(int m=1;m<_criteria;m++)
                {
                    if(MultipliedRowAbsSquaredDifference[m]>jmax)
                    {
                        jmax=MultipliedRowAbsSquaredDifference[m];
                    }
                }

                // find Gj max
                double gjmax=0;
                if(tabularMatrix.at(p).at(q).size()>0)
                {
                    gjmax=MultipliedRowAbsSquaredDifference[tabularMatrix.at(p).at(q).at(0)-1];
                    for(auto tabularInt :tabularMatrix.at(p).at(q) )
                    {
                        if(MultipliedRowAbsSquaredDifference[tabularInt-1]>gjmax)
                        {
                            gjmax=MultipliedRowAbsSquaredDifference[tabularInt-1];
                        }
                    }
                }


                double sdj = qSqrt(jmax/_subGroup);
                double gsdj =  qSqrt(gjmax/_subGroup);

                double result=0;
                if(gsdj!=0 && sdj!=0)
                {
                    result = gsdj/sdj;
                }

                GMat[p][q]=round(result);
            }
        }
    }
    return GMat;
}

vector2D<int> Electre1Method::getHLmatrix(vector2D<double> &matrix, const double &barValue, const char &matType)
{
    if(!(matType=='H' || matType=='L')) return vector2D<int>();

    vector2D<int> HLmat = vector2D<int>(_alternatives,vector1D<int>(_alternatives,0));
    for(int i=0;i<_alternatives;i++)
    {
        for(int j=0;j<_alternatives;j++)
        {
            if(i==j)continue;
            else
            {
                if(matType=='H')
                {
                    if( (matrix.at(i).at(j)>barValue) ||
                        qFuzzyCompare(matrix.at(i).at(j),barValue))
                        HLmat[i][j]=1;
                }
                else
                {
                    if(matrix.at(i).at(j)<barValue)
                        HLmat[i][j]=1;
                }
            }
        }
    }
    return HLmat;
}

vector2D<bool> &  Electre1Method::calculateMmatrix(vector2D<int> &Hmat, vector2D<int> &Lmat)
{
    _mMat = vector2D<bool>(_alternatives,vector1D<bool>(_alternatives,0));
    for(int i=0;i<_alternatives;i++)
    {
        for(int j=0;j<_alternatives;j++)
        {
            if(i==j)continue;
            else
            {
                _mMat[i][j]=Hmat[i][j]*Lmat[i][j];
            }
        }
    }

    return _mMat;
}

void Electre1Method::calculateRank(vector2D<int> &H,
                                   vector2D<int> &L,vector2D<bool> &M,
                                   vector2D<double> &F,vector2D<double> &G)
{
    _rankingMap.clear();
    int comparable;
    double score,fRowSum,gRowSum;

    if(_saveSteps){

        writeStep("Outranking relationship table",true);
        TableWriter tableWriter(_alternatives*(_alternatives-1)+1,5,true,true);
        tableWriter.insertTopLeft("Pair");
        tableWriter.insertHheaderAt(0,"H");
        tableWriter.insertHheaderAt(1,"L");
        tableWriter.insertHheaderAt(2,"M");
        tableWriter.insertHheaderAt(3,"Ranking");

        TableWriter concordTable(3,_alternatives+1,true,false);
        TableWriter discordTable(3,_alternatives+1,true,false);

        concordTable.insertVheaderAt(0,"Sum of concordance score");
        concordTable.insertVheaderAt(1,"Weights of comparable pairs");
        concordTable.insertVheaderAt(2,"Weighted concordance score");

        discordTable.insertVheaderAt(0,"Sum of discordance score");
        discordTable.insertVheaderAt(1,"Weights of incomparable pairs");
        discordTable.insertVheaderAt(2,"Weighted discordance score");

        int currentIndex = 0;
        for(int alternative = 0; alternative<_alternatives; alternative++){
            score = fRowSum = gRowSum = comparable = 0;
            for(int innerAlt = 0; innerAlt<_alternatives; innerAlt++){
                if(alternative != innerAlt) {

                    tableWriter.insertVheaderAt(currentIndex,"("+QString::number(alternative+1)+","+QString::number(innerAlt+1)+")");
                    tableWriter.insertDataAt(currentIndex,0,H[alternative][innerAlt]);
                    tableWriter.insertDataAt(currentIndex,1,L[alternative][innerAlt]);
                    tableWriter.insertDataAt(currentIndex,2,M[alternative][innerAlt]);

                    if(H[alternative][innerAlt]==1 && L[alternative][innerAlt]==1 && M[alternative][innerAlt]==1){
                        comparable++;
                        tableWriter.insertDataAt(currentIndex,3,QString::number(alternative+1)+"--"+QString::number(innerAlt+1));
                    }
                    else tableWriter.insertDataAt(currentIndex,3,"Incomparable");

                    currentIndex++;
                }
                fRowSum += F[alternative][innerAlt];
                gRowSum += G[alternative][innerAlt];
            }

            concordTable.insertDataAt(0,alternative,fRowSum,3);
            concordTable.insertDataAt(1,alternative,comparable);
            concordTable.insertDataAt(2,alternative,comparable*fRowSum,3);

            discordTable.insertDataAt(0,alternative,gRowSum,3);
            discordTable.insertDataAt(1,alternative,_alternatives-comparable-1);
            discordTable.insertDataAt(2,alternative,(_alternatives-comparable-1)*gRowSum,3);

            score = (comparable*fRowSum) - (_alternatives-comparable-1)*gRowSum;
            _rankingMap.insert(std::pair<double,int>(score,alternative));
        }

        writeStep(tableWriter.getTable());
        writeStep("",true);
        writeStep(concordTable.getTable());
        writeStep("",true);
        writeStep(discordTable.getTable());


        tableWriter.resize(_alternatives+1,3,true,true);
        writeStep("Ranking",true);
        int rankIndex =0;
        tableWriter.insertTopLeft("Rank");
        tableWriter.insertHheaderAt(0,"Alternative");
        tableWriter.insertHheaderAt(1,"Score");
        for (auto it = _rankingMap.rbegin(); it != _rankingMap.rend(); ++it) {
            tableWriter.insertVheaderAt(rankIndex,rankIndex+1);
            tableWriter.insertDataAt(rankIndex,0,getAlternativeName(it->second));
            tableWriter.insertDataAt(rankIndex,1,it->first,3);
            rankIndex++;
        }
        writeStep(tableWriter.getTable());

    }
    else{
        for(int alternative = 0; alternative<_alternatives; alternative++){
            score = fRowSum = gRowSum = comparable = 0;
            for(int innerAlt = 0; innerAlt<_alternatives; innerAlt++){
                if(alternative != innerAlt) {
                    if(H[alternative][innerAlt]==1 && L[alternative][innerAlt]==1 && M[alternative][innerAlt]==1){
                        comparable++;
                    }
                }
                fRowSum += F[alternative][innerAlt];
                gRowSum += G[alternative][innerAlt];
            }
            score = (comparable*fRowSum) - (_alternatives-comparable-1)*gRowSum;
            _rankingMap.insert(std::pair<double,int>(score,alternative));
        }
    }
}

void Electre1Method::clear()
{
    _mMat.clear();
    _rankingMap.clear();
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

QString Electre1Method::stepsFilePath()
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

void Electre1Method::writeStep(const QString &data, bool para)
{
    if(para)stepsFileStream<<"<br><p>"+data+"</p>";
    else stepsFileStream<<data;
}

void Electre1Method::setExampleDecisionMakerData()
{
    _dataModel->setData(exampleModelData);
}

QString Electre1Method::getAlternativeName(int index)
{
    QString alternative = _dataModel->headerData(index,Qt::Vertical).toString();
    elideString(alternative,Clipboard::AlternativeTextWidth);
    return alternative;
}

QString Electre1Method::getCriteiraName(int index)
{
    QString criteira = _dataModel->headerData(index,Qt::Horizontal).toString();
    elideString(criteira,Clipboard::critieraTextWidth);
    return criteira;
}

void Electre1Method::elideString(QString & value,int maxSize){
    value = Clipboard::qmlFontMetrics.elidedText(value, Qt::ElideMiddle, maxSize);
}

void Electre1Method::saveStepsToFile(QString fileName)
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


































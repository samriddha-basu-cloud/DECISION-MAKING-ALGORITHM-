#include "pffunctions.h"
#include<QtCore>

LPFunction::LPFunction(double u, double v, bool max){
    this->u = u;
    this->v =v;
    this->max = max;
}

CLP::CLP(double q, bool max)
{
    this->q = q;
    this->max = max;
}

CCP::CCP(double sigma, bool max)
{
    this->sigma = sigma;
    this->max = max;
}

QCP::QCP(double k, bool max)
{
    this->k = k;
    this->max = max;
}

LCP::LCP(double l, double m, bool max)
{
    this->l = l;
    this->m = m;
    this->max = max;
}


UCP::UCP(bool max)
{
    this->max = max;
}

bool PFunction::filterMinMax(double &x, bool max)
{
    /*
     * Max => +ve considered as +ve and -ve become 0
     * Min => -ve considered as +ve and +ve become 0
    */
    if(max){
        if(x<0){
            x = 0;
            return false;
        }
    }
    else{
        if(x>0){
            x=0;
            return false;
        }
        else  x = -x;
    }
    return true;
}

PFunction* PFunction::parse(QString function, bool * ok)
{
    //         LP(u,v,max)","CLP(q,max)","CCP(σ,max)","QCP(k,max)","LCP(l,m,max)","UCP(max)
    //     // LP(0.02,0.1,max) ,, CLP(0.1,max) ,, CCP(0.01,min) ,, QCP(0.01,max) ,, LCP(0.05,0.1,min) ,, UCP(min)
    *ok = false;
    QStringList parts = function.trimmed().split("(");
    QString functionName = parts.first().trimmed();
    if(functionName=="LP"){
        QStringList params = parts.last().split(",");
        if(params.size()==3){
            double u;
            if(checkAndGetFloat(params.first(),u)){
                double v;
                if(checkAndGetFloat(params[1],v)){
                    QString max = params[2].trimmed().remove(")");
                    if(max=="max" || max=="min"){
                        *ok =true;
                        return new LPFunction(u,v,max=="max");
                    }
                }
            }
        }
    }
    else if(functionName=="CLP"){
        QStringList params = parts.last().split(",");
        if(params.size()==2){
            double q;
            if(checkAndGetFloat( params.first(),q)){
                QString max = params.last().trimmed().remove(")");
                if(max=="max" || max=="min"){
                    *ok =true;
                    return new CLP(q,max=="max");
                }
            }
        }
    }
    else if(functionName=="CCP"){
        QStringList params = parts.last().split(",");
        if(params.size()==2){
            double sigma;
            if(checkAndGetFloat( params.first(),sigma)){
                QString max = params.last().trimmed().remove(")");
                if(max=="max" || max=="min"){
                    *ok =true;
                    return new CCP(sigma,max=="max");
                }
            }
        }
    }
    else if(functionName=="QCP"){
        QStringList params = parts.last().split(",");
        if(params.size()==2){
            double k;
            if(checkAndGetFloat(params.first(),k)){
                QString max = params.last().trimmed().remove(")");
                if(max=="max" || max=="min"){
                    *ok =true;
                    return new QCP(k,max=="max");
                }
            }
        }
    }
    else if(functionName=="LCP"){
        QStringList params = parts.last().split(",");
        if(params.size()==3){
            double l;
            if(checkAndGetFloat(params.first(),l)){
                double m;
                if(checkAndGetFloat(params[1],m)){
                    QString max = params[2].trimmed().remove(")");
                    if(max=="max" || max=="min"){
                        *ok =true;
                        return new LCP(l,m,max=="max");
                    }
                }
            }
        }
    }
    else if(functionName=="UCP"){
        QString max = parts.last().trimmed().remove(")");
        if(max=="max" || max=="min"){
            *ok=true;
            return new UCP(max=="max");
        }
    }
    return nullptr;
}

bool PFunction::checkAndGetFloat(const QString &floatString, double & result){
    bool ok = false;
    result = floatString.trimmed().toDouble(&ok);
    if(!ok) return false;
    if( !(qFuzzyCompare(result,0) || qFuzzyCompare(result,1)) ){
        if(result< 0 || result> 1){
            return false;
        }
    }
    return true;
}

void LPFunction::apply(double &x){
    if(filterMinMax(x,max)){
        if(qFuzzyCompare(x,u) || x<u ){
            x = 0;
        }
        else if( x > u+v){
            x = 1;
        }
        else  x = (x-u)/v;
    }
}


void CLP::apply(double &x)
{
    if(filterMinMax(x,max)){
        if(qFuzzyCompare(x,q) || x<q){
            x = x/q;
        }
        else x = 1;
    }
}

void CCP::apply(double &x)
{
    if(filterMinMax(x,max)){
        if(qFuzzyCompare(x,0) || x<0){
            x = 0;
        }
        else {
            x = 1- exp( -(x*x)/(2*sigma*sigma) );
        }
    }
}

void QCP::apply(double &x)
{
    if(filterMinMax(x,max)){
        if(x>k)x = 1;
        else x = 0;
    }
}

void LCP::apply(double &x)
{
    if(filterMinMax(x,max)){
        if(qFuzzyCompare(x,l) || x<l ){
            x = 0;
        }
        else if( x > l+m){
            x = 1;
        }
        else  x = 0.5;
    }
}

void UCP::apply(double &x)
{
    if(filterMinMax(x,max)){
        if(x>0)x =1;
        else x = 0;
    }
}

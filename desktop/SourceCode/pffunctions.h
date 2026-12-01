#ifndef PFFUNCTIONS_H
#define PFFUNCTIONS_H
#include<QString>

// LP(u,v,max)","CLP(q,max)","CCP(σ,max)","QCP(k,max)","LCP(l,m,max)","UCP(max)
class PFunction{
public:
    virtual void apply(double & x) = 0;
    bool filterMinMax(double & x,bool max);
    static PFunction* parse(QString function, bool *ok);
private:
    static bool checkAndGetFloat(const QString & floatString,double & result);
};

/* changed LP to LPFunction because of Conflict with Windows API LP */
class LPFunction:public PFunction{
public:
    LPFunction(double u,double v,bool max);
    void apply(double & x)override;
private:
    double u,v;
    bool max;
};

class CLP:public PFunction{
public:
    CLP(double q,bool max);
    void apply(double & x)override;
private:
    double q;
    bool max;
};


class CCP:public PFunction{
public:
    CCP(double sigma,bool max);
    void apply(double & x)override;
private:
    double sigma;
    bool max;
};

class QCP:public PFunction{
public:
    QCP(double k,bool max);
    void apply(double & x)override;
private:
    double k;
    bool max;
};

class LCP:public PFunction{
public:
    LCP(double l,double m,bool max);
    void apply(double & x)override;
private:
    double l,m;
    bool max;
};

class UCP:public PFunction{
public:
    UCP(bool max);
    void apply(double & x)override;
private:
    bool max;
};


#endif // PFFUNCTIONS_H

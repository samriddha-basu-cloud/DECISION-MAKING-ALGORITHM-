#ifndef MACRO_H
#define MACRO_H

#define DECLARE_PROPERTY(type,name,Name) \
public : \
    Q_PROPERTY(type name READ name WRITE set##Name NOTIFY name##Changed) \
    const type & name() const; \
    void set##Name(const type & new##Name); \
    signals: \
    Q_SIGNAL void name##Changed(); \
    private : \
    type _##name;

#define DEFINE_PROPERTY(type,name,Name,class) \
const type & class::name() const \
{\
        return _##name;\
}\
    \
    void class::set##Name(const type &new##Name)\
{\
        if ( _##name == new##Name)\
        return;\
        _##name = new##Name;\
        emit name##Changed();\
}


#define DECLARE_POINTER_PROPERTY(type,name,Name) \
public : \
    Q_PROPERTY(type * name READ name WRITE set##Name NOTIFY name##Changed) \
    type * name() const; \
    void set##Name(type * new##Name); \
    signals: \
    Q_SIGNAL void name##Changed(); \
    private : \
    type * _##name;

#define DEFINE_POINTER_PROPERTY(type,name,Name,class) \
type * class::name() const \
{\
        return _##name;\
}\
    \
    void class::set##Name(type * new##Name)\
{\
        if ( _##name == new##Name)\
        return;\
        _##name = new##Name;\
        emit name##Changed();\
}


#endif // MACRO_H

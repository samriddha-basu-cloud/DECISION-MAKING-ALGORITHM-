#ifndef TYPEDEF_H
#define TYPEDEF_H
#include<vector>

template <typename N>
using vector1D = std::vector<N>;

template <typename N>
using vector2D = std::vector<std::vector<N>>;

template <typename N>
using vector3D = std::vector<std::vector<std::vector<N>>>;

template <typename N>
using vector4D = std::vector<std::vector<std::vector<std::vector<N>>>>;

#endif // TYPEDEF_H
